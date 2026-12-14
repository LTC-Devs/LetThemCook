"""Check the number of every recipe against the index.

Wrong numbers are corrected, recipes printed as tables are added, titles are completed from the index and duplicates
are merged.
"""

import difflib
import re

from lib.book import LOWER, UPPER, book_order, load_index, normalize
from lib.common import NUMBERED, SPLIT, load_json, save_json

INDEX = load_index()


def letters(title):
    return " ".join(re.sub(r"[^a-z ]", " ", normalize(title)).split())


def index_title(number):
    title = INDEX[number][1]
    return title[0].upper() + title[1:]


def similarity(title, number):
    """How well a title fits an index entry, from 0 to 1."""
    title = letters(title)
    expected = letters(INDEX[number][1]) if number in INDEX else ""
    if not title or not expected:
        return 0
    ratio = difflib.SequenceMatcher(None, title, expected).ratio()
    # cut short, or with extra text at the end
    if len(title) >= 4 and (expected.startswith(title) or title.startswith(expected)):
        return max(0.8, ratio)
    return ratio


def best_match(title, numbers, gap):
    """The number whose index entry fits the title. The fewer recipes it can be, the less similar it has to be."""
    best = max(numbers, key=lambda n: similarity(title, n), default=None)
    if best and similarity(title, best) >= (0.6 if gap <= 60 else 0.75):
        return best
    return None


def nearest_confirmed(recipes, start):
    """For each recipe, the last confirmed number before it."""
    numbers, last = [], start
    for recipe in recipes:
        numbers.append(last)
        if recipe["ok"]:
            last = recipe["number"]
    return numbers


def correct_numbers(recipes):
    for recipe in recipes:
        recipe["model_number"] = recipe["number"]
        recipe["ok"] = similarity(recipe["title"], recipe["number"]) >= 0.75

    previous = nearest_confirmed(recipes, 0)
    following = nearest_confirmed(recipes[::-1], max(INDEX) + 1)[::-1]

    for recipe, before, after in zip(recipes, previous, following, strict=True):
        recipe["after"] = before
        if recipe["ok"]:
            continue
        low, high = sorted((before, after))
        title = recipe["title"]
        candidates = {n for n in range(low - 3, high + 4) if n in INDEX}
        candidates |= {int(n) for n in re.findall(r"\d{1,4}", title) if int(n) in INDEX}
        match = best_match(title, candidates, high - low)
        if match:
            recipe["number"] = match
        elif recipe["number"] and low < recipe["number"] < high:
            if title:
                recipe["review"].append("title differs from index")
            # a sentence or an ingredient line, not a title
            if len(title) > 50 or re.search(r"\d", title):
                recipe["title"] = ""
        else:
            recipe["number"] = None


def parse_table(heading, html):
    """Read the recipes the OCR took for a table: cells with the number, title, ingredients and instructions."""
    recipes = []
    for row in re.findall(r"<tr>(.*?)</tr>", html):
        cells = [cell.replace("\\n", "\n").strip() for cell in re.findall(r"<td[^>]*>(.*?)</td>", row)]
        numbers = [int(c) for c in cells if re.fullmatch(r"\d{1,4}", c) and int(c) in INDEX]
        texts = [c for c in cells if c and not re.fullmatch(r"\d{1,4}", c)]
        if not texts:
            continue

        number = numbers[0] if numbers else None
        fits = [similarity(cell.split("\n")[0], number) for cell in texts]
        if max(fits) >= 0.6:
            title_cell = texts[fits.index(max(fits))]
            title, _, instructions = title_cell.partition("\n")
            lists = [c for c in texts if c is not title_cell]
            starts_with_amount = re.match(r"^(\d|ok\.)", instructions.strip())
            if starts_with_amount and not re.search(rf"[{LOWER}]\.\s+[{UPPER}]", instructions):
                lists.append(instructions)
                instructions = ""
            ingredients = [
                x.strip()
                for c in lists
                for x in re.split(r"(?:[,;]\s+|(?<!\d)[,;])(?![^()]*\))", c)
                if x.strip()
            ]
            recipes.append(
                {
                    "number": number,
                    "title": title.strip(" \\"),
                    "ingredients": ingredients,
                    "instructions": instructions.strip(),
                    "sub": heading,
                    "review": [],
                    "table": True,
                }
            )
        elif recipes:  # the row under a recipe has its instructions
            recipes[-1]["instructions"] = " ".join([recipes[-1]["instructions"], *texts]).strip()
    return recipes


def complete_title(recipe):
    number = recipe["number"]
    own_numbers = {str(number), str(recipe.get("model_number"))}
    title = " ".join(word for word in recipe["title"].split() if word not in own_numbers)
    if number not in INDEX:
        return title

    if similarity(title, number) < 0.75:  # two titles in one: "Omlet z pieczarkami.344 omlet z grzybami"
        parts = [part.strip(" .,") for part in re.split(r"\d+", title)]
        best = max(parts, key=lambda part: similarity(part, number))
        if similarity(best, number) >= 0.75:
            title = best

    expected = letters(INDEX[number][1])
    cut_short = expected.startswith(letters(title))
    runs_on = letters(title).startswith(expected) and len(letters(title)) > len(expected) + 5
    return index_title(number) if cut_short or runs_on else title


def length(recipe):
    return len(recipe["instructions"]) + sum(map(len, recipe["ingredients"]))


def merge_duplicates(recipes):
    by_number = {}
    for recipe in recipes:
        if recipe["number"]:
            by_number.setdefault(recipe["number"], []).append(recipe)

    dropped = set()
    for number, group in by_number.items():
        group.sort(
            key=lambda r: (r.get("table", False), similarity(r["title"], number), length(r)), reverse=True
        )
        kept = group[0]
        for recipe in group[1:]:
            contained = normalize(recipe["instructions"]) in normalize(kept["instructions"]) and set(
                recipe["ingredients"]
            ) <= set(kept["ingredients"])
            if contained:
                dropped.add(id(recipe))
            # one recipe split in two
            elif not kept["instructions"] and not recipe["ingredients"]:
                kept["instructions"] = recipe["instructions"]
                dropped.add(id(recipe))
            elif not kept["ingredients"] and not recipe["instructions"]:
                kept["ingredients"] = recipe["ingredients"]
                dropped.add(id(recipe))
            else:
                recipe["number"] = None
                recipe["review"].append(f"same number as recipe {number}")
    return [recipe for recipe in recipes if id(recipe) not in dropped]


def use_free_numbers(recipes):
    """Give recipes that have no number one that is still missing between their neighbours."""
    used = {r["number"] for r in recipes if r["number"]}
    for i, recipe in enumerate(recipes):
        if recipe["number"] or not recipe["title"]:
            continue
        before = next((r["number"] for r in reversed(recipes[:i]) if r["number"]), 0)
        after = next((r["number"] for r in recipes[i + 1 :] if r["number"]), max(INDEX) + 1)
        low, high = sorted((before, after))
        candidates = [n for n in range(low - 3, high + 4) if n in INDEX and n not in used]
        match = best_match(recipe["title"], candidates, high - low)
        if match:
            recipe["number"] = match
            recipe["review"] = [x for x in recipe["review"] if not x.startswith("same number")]
            used.add(match)


def main():
    split = load_json(SPLIT)
    recipes = split["recipes"]
    correct_numbers(recipes)
    for heading, html in split["tables"]:
        recipes += parse_table(heading, html)
    for recipe in recipes:
        recipe["title"] = complete_title(recipe)

    recipes = merge_duplicates(recipes)
    recipes.sort(key=book_order)
    use_free_numbers(recipes)
    recipes.sort(key=book_order)

    save_json(recipes, NUMBERED)
    print(f"{len(recipes)} recipes, {sum(1 for r in recipes if r['number'])} with a number")


if __name__ == "__main__":
    main()
