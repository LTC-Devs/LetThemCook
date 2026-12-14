"""Turn the recipes into database rows: categories, recipes with their steps, ingredients with amounts."""

import re

from lib.book import UPPER
from lib.common import PARSED, RECIPES, load_json, print_counts, save_json
from lib.ingredients import IngredientTable, canonical_names
from lib.parsing import parse_item, split_line, vague_unit
from rules.book_fixes import BOOK_FIXES

BOOK_FIXES = [(number, re.compile(pattern), replacement) for number, pattern, replacement in BOOK_FIXES]

SENTENCE_END = re.compile(rf"(?<=[.!?])\s+(?=[{UPPER}(„])")
ABBREVIATION = re.compile(
    r"(?:\b(?:p|ok|np|tzn|tj|str|wg|ul|godz|min|szt|dkg|cm|łyż|tzw|m\.in|im)|\d)\.$", re.IGNORECASE
)
SHORT_STEP = 25

# An ingredient for this doesn't belong to the group above it: "4 dkg masła do polania" after "nadzienie: ...".
ENDS_GROUP = re.compile(r"\bdo (?:formy|polania|smażenia|smarowania|posmarowania|wysypania)\b")

# The book's recipes are for 4 people, apart from these.
NO_SERVINGS = re.compile(
    r"^(?:Sosy|Ciasta|Napoje|Przetwory|Wywary i zasmażki|Sosy do potraw słodkich)$", re.IGNORECASE
)
NO_SERVINGS_TITLE = re.compile(
    r"^Pasztet\b|\b(?:[Gg]ęś|Indy\w*)\b|peklowan|^Galareta mięsna do zalewania|^Smalec"
)


def split_steps(text):
    """One step per sentence, except that very short ones are joined with a neighbour."""
    sentences = []
    for paragraph in re.split(r"\n\s*\n", text):
        current = ""
        for part in SENTENCE_END.split(paragraph.strip()):
            current = f"{current} {part}".strip()
            if not ABBREVIATION.search(current):
                sentences.append(current)
                current = ""
        if current:
            sentences.append(current)

    steps = []
    for sentence in sentences:
        if steps and (len(sentence) < SHORT_STEP or len(steps[-1]) < SHORT_STEP):
            steps[-1] += f" {sentence}"
        else:
            steps.append(sentence)
    return steps


def fix_text(number, text):
    for only_for, pattern, replacement in BOOK_FIXES:
        if only_for in (None, number):
            text = pattern.sub(replacement, text)
    return text


def servings(title, category, chapter):
    if NO_SERVINGS.match(category) or NO_SERVINGS.match(chapter) or NO_SERVINGS_TITLE.search(title):
        return None
    return 4


def parse_items(recipe, ingredients):
    items = []
    group, alternative = None, 0
    for line in recipe["ingredients"]:
        for text in split_line(line):
            # "lub 80 dkg rostbefu" is an alternative to the line before it
            continues = re.match(r"^(?:lub|albo)\s+", text)
            new_group, optional, options = parse_item(text[continues.end() :] if continues else text)
            if new_group:
                group = new_group
            elif group and ENDS_GROUP.search(text):
                group = None

            found = {}
            for low, high, unit, option in options:
                for name in canonical_names(option):
                    found.setdefault(name, (low, high, unit))

            alternative_group = None
            if continues and items:
                if not items[-1]["alternative_group"]:
                    alternative += 1
                    items[-1]["alternative_group"] = alternative
                alternative_group = items[-1]["alternative_group"]
            elif len(options) > 1 and len(found) > 1:
                alternative += 1
                alternative_group = alternative

            for name, (low, high, unit) in found.items():
                if name is None:
                    print(f"  recipe {recipe['number']}: unknown ingredient: {text}")
                    continue
                if low is None and not unit:
                    unit = vague_unit(text, name)
                items.append(
                    {
                        "ingredient_id": ingredients.id_of(name),
                        "amount": low,
                        "amount_max": high,
                        "unit": unit,
                        "group": group,
                        "alternative_group": alternative_group,
                        "is_optional": optional,
                        "original": text,
                    }
                )
    return items


def build(book):
    db = {"Category": [], "Ingredient": [], "IngredientFeatureLink": [], "Recipe": [], "RecipeItem": []}
    ingredients = IngredientTable(db)

    def add(table, **row):
        row = {"id": len(db[table]) + 1, **row}
        db[table].append(row)
        return row["id"]

    for chapter, categories in book.items():
        chapter_name = chapter.capitalize()
        chapter_id = add("Category", name=chapter_name, parent_id=None)
        for category, recipes in categories.items():
            if category == chapter_name:
                category_id = chapter_id
            else:
                category_id = add("Category", name=category, parent_id=chapter_id)
            for recipe in recipes:
                recipe_id = add(
                    "Recipe",
                    owner_id=None,
                    name=recipe["title"],
                    category_id=category_id,
                    source_number=str(recipe["number"]),
                    base_servings=servings(recipe["title"], category, chapter_name),
                    steps=split_steps(fix_text(recipe["number"], recipe["instructions"])),
                )
                for item in parse_items(recipe, ingredients):
                    add("RecipeItem", recipe_id=recipe_id, **item)
    return db


def main():
    db = build(load_json(RECIPES))
    save_json(db, PARSED)
    print_counts(db)


if __name__ == "__main__":
    main()
