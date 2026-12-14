"""Clean up the text and sort the recipes into chapters and categories."""

import re
from collections import Counter

from lib.book import CHAPTERS, LOWER, load_index, normalize
from lib.common import NOTES, RECIPES, REVIEWED, load_json, polish_dictionary, save_json

INDEX = load_index()

WORDS = re.compile(r"[^\W\d_]+|\d+")
PUNCTUATION = re.compile(r"[,.;:]")
HYPHENATED = re.compile(rf"\b([^\W\d_][{LOWER}]+)-( ?)(?!(?:lub|i|albo|oraz|czy)\b)([{LOWER}]{{2,}})\b")

# the OCR sometimes uses Cyrillic letters that look the same
CYRILLIC = str.maketrans("аејкмнорстуых", "aejkmnorstuyh")

CATEGORY_FIXES = {
    "POTRAWY Z JAJ JAJ": "POTRAWY Z JAJ",
    "POTRAWYZ JAJ": "POTRAWY Z JAJ",
    "PRZEKASKI Z JAJ": "PRZEKĄSKI Z JAJ",
    "POTRAWY Z MAKI": "POTRAWY Z MĄKI",
    "POTRAWY SŁODKIE Z MAKI": "POTRAWY SŁODKIE Z MĄKI",
    "POTRAWY ŚLODKIE Z MĄKI": "POTRAWY SŁODKIE Z MĄKI",
    "NAPOJE GORACE": "NAPOJE GORĄCE",
    # the heading of a table printed just before this category
    "TEMPERATURA PIEKARNIKA DO WYPIEKU CIAST I INNYCH WYROBÓW SŁODKICH": "CIASTA KRUCHE",
}


def repeated_words(before, after):
    """How many words at the end of one list are repeated at the start of the other."""
    for n in range(min(len(before), len(after)), 1, -1):
        if [normalize(w.group()) for w in before[-n:]] == [normalize(w.group()) for w in after[:n]]:
            return n
    return 0


def remove_repeats(text):
    """Merging the OCR readings left some text in twice: "obrać z powięzi, a jeżeli..., obrać z powięzi, a jeżeli".

    The copy with more punctuation is kept.
    """
    while True:
        for dots in re.finditer(r"\.{3,}", text):
            before = list(WORDS.finditer(text, max(0, dots.start() - 400), dots.start()))[-40:]
            after = list(WORDS.finditer(text, dots.end(), dots.end() + 400))[:40]
            n = repeated_words(before, after)
            if n:
                start, end = before[-n].start(), after[n - 1].end()
                first, second = text[start : dots.start()], text[dots.end() : end]
                if len(PUNCTUATION.findall(first)) <= len(PUNCTUATION.findall(second)):
                    text = text[:start] + text[dots.end() :].lstrip()
                else:
                    text = text[: dots.start()] + text[end:]
                break
        else:
            return text


def join_hyphenated(m):
    """Join "su-rówka" and "przy- kryte", but not "truskawkowo-agrestowy" or "cukru- pudru"."""
    first, space, second = m.groups()
    if polish_dictionary().lookup(first + second):
        return first + second
    return f"{first}-{second}" if space else m.group()


def tidy(text):
    text = remove_repeats(text).translate(CYRILLIC)
    text = re.sub(r"\s*(\[\[|\]\])\s*", " ", text)  # left over from step 003
    text = re.sub(r"(?<!\n)\n(?!\n)", " ", text)
    text = re.sub(r"(\d) \| (?=l\b)", r"\1 ", text)  # "1/2 | l"
    text = re.sub(r"\s*\|+\s*", " ", text)
    text = re.sub(r"(\d) I\b", r"\1 l", text)  # "1/8 I śmietany"
    text = re.sub(r"\bkoperk\b", "koperek", text)
    text = re.sub(r"[ \t]{2,}", " ", text)
    text = re.sub(r" +([,.;:)])", r"\1", text)
    return HYPHENATED.sub(join_hyphenated, text).strip()


def category_name(heading):
    heading = re.sub(r"CIE[LŁ][EĘ][CĆ]INY", "CIELĘCINY", heading)
    # "POTRAWY Z DROBIU POTRAWY Z DROBIU GOTOWANE"
    for m in re.finditer(" ", heading):
        if heading[m.end() :].startswith(heading[: m.start()]):
            heading = heading[m.end() :]
            break
    return CATEGORY_FIXES.get(heading, heading).capitalize()


def chapters_of_headings(recipes):
    """Heading -> the chapter that most of its first recipes are in."""
    chapters = {}
    for recipe in recipes:
        if recipe["number"] in INDEX:
            chapters.setdefault(recipe["sub"], []).append(INDEX[recipe["number"]][0])
    return {heading: Counter(found[:5]).most_common(1)[0][0] for heading, found in chapters.items()}


def assign_categories(recipes):
    """Yields (recipe, chapter, category)."""
    heading_chapters = chapters_of_headings(recipes)
    chapter, heading = CHAPTERS[0], None
    heading_from_text = False

    for recipe in recipes:
        number, own_heading = recipe["number"], recipe["sub"]
        previous = chapter
        if number in INDEX:
            chapter = INDEX[number][0]
        elif not number:
            chapter = heading_chapters.get(own_heading, chapter)

        unknown_heading = not number and own_heading not in heading_chapters
        if heading_chapters.get(own_heading) == chapter or unknown_heading:
            heading, heading_from_text = own_heading, True
        elif chapter != previous or not heading_from_text:
            subheading = INDEX[number][2] if number in INDEX else None
            heading = subheading or (heading if chapter == previous else chapter)
            heading_from_text = False
        if recipe.get("heading"):
            heading, heading_from_text = recipe["heading"], False

        yield recipe, chapter, category_name(heading or chapter)


def clean_instructions(recipe):
    """Remove the recipe's title and number from the start of its instructions."""
    text, title = recipe["instructions"], recipe["title"]
    if title and re.match(re.escape(title) + r"\s*(\n|\d)", text) and len(text) > len(title) + 20:
        text = text[len(title) :]
    if recipe["number"]:
        text = re.sub(rf"^\s*{recipe['number']}\b[.,]?\s*", "", text)
    return tidy(text)


def check(recipe):
    if recipe.get("reviewed"):
        return
    if not recipe["number"]:
        recipe["review"].append("no number")
    if not recipe["ingredients"] and "przepis" not in normalize(recipe["instructions"]):
        recipe["review"].append("no ingredients")
    if not recipe["instructions"]:
        recipe["review"].append("no instructions")


def main():
    book, notes = {}, {}
    numbers, flagged = [], 0
    for recipe, chapter, category in assign_categories(load_json(REVIEWED)):
        if recipe.get("intro"):
            notes.setdefault(chapter, {}).setdefault(category, []).append(tidy(recipe["instructions"]))
            continue
        check(recipe)
        numbers.append(recipe["number"])
        flagged += bool(recipe["review"])
        book.setdefault(chapter, {}).setdefault(category, []).append(
            {
                "id": recipe.get("id"),
                "number": recipe["number"],
                "title": tidy(recipe["title"]),
                "ingredients": [tidy(line) for line in recipe["ingredients"]],
                "instructions": clean_instructions(recipe),
                "review": recipe["review"],
            }
        )

    save_json(book, RECIPES)
    save_json(notes, NOTES)
    missing = set(INDEX) - set(numbers)
    print(f"{len(numbers)} recipes, {len(missing)} missing from the index, {flagged} to review")
    if flagged:
        print(f"Check them in {RECIPES.name} and correct them in step 8")


if __name__ == "__main__":
    main()
