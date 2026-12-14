"""Build the final database: one list of rows per table, with ids as plain integers."""

import re

from lib.common import DATABASE, EXPANDED, load_json, print_counts, save_json
from lib.ingredients import FEATURE_IDS
from lib.items import items_by_recipe
from lib.units import choose_base_units, convert
from rules.ingredients import FEATURES

# What is left of references to other recipes and pages.
REFERENCES = [
    re.compile(r"\s*\((?:(?:wg|według|patrz)\s+)?przepis\w*\s+\d[^)]*\)"),
    re.compile(r",?\s*(?:(?:według|wg|jak w)\s+)przepis\w*\s+\d+(?:\s*(?:,|i|lub|albo|—|-)\s*\d+)*"),
    re.compile(r"\s*\((?:p\.|patrz)\s[^)]*\)|\s*\(str\.\s*\d+\)"),
    re.compile(r"\s*\([^()]*(?:przepis\w*\s+\d|\bp\. wstęp|\bpatrz\b)[^()]*\)"),
    re.compile(r",\s*p\. wstęp[^,.)]*"),
]


def remove_references(steps):
    cleaned = []
    for step in steps:
        for pattern in REFERENCES:
            step = pattern.sub("", step)
        step = re.sub(r"\s+([,.;:])", r"\1", step).strip()
        if re.search(r"\w", step):
            cleaned.append(step)
    return cleaned


def clear_lone_seasoning(db):
    """Drop "do smaku" in recipes where it applies to every ingredient, like dried dill."""
    for items in items_by_recipe(db).values():
        if all(item["unit"] == "do smaku" for item in items):
            for item in items:
                item["unit"] = None


def drop_unused_ingredients(db):
    used = {item["ingredient_id"] for item in db["RecipeItem"]}
    db["Ingredient"] = [row for row in db["Ingredient"] if row["id"] in used]
    new_ids = {row["id"]: i for i, row in enumerate(db["Ingredient"], 1)}
    for row in db["Ingredient"]:
        row["id"] = new_ids[row["id"]]
    db["IngredientFeatureLink"] = [x for x in db["IngredientFeatureLink"] if x["ingredient_id"] in used]
    for row in db["RecipeItem"] + db["IngredientFeatureLink"]:
        row["ingredient_id"] = new_ids[row["ingredient_id"]]


def export_items(db, names, base_units):
    rows = []
    for item in db["RecipeItem"]:
        ingredient = item["ingredient_id"]
        name, base = names[ingredient], base_units[ingredient]
        amount, amount_max, note = convert(item, name, base)
        if amount is None and item["amount"] is not None and not item["unit"].startswith("×"):
            print(f"  can't convert {item['unit']} of {name} to {base}: {item['original']}")
        alternative = item["alternative_group"]
        rows.append(
            {
                "id": item["id"],
                "recipe_id": item["recipe_id"],
                "ingredient_id": ingredient,
                "amount": amount,
                "amount_max": amount_max,
                "quantity_note": note,
                "group": item["group"],
                "alternative_group": None if alternative is None else str(alternative),
                "is_optional": item["is_optional"],
                # not imported, for checking against the book
                "original": item["original"],
                "book_amount": item["amount"],
                "book_amount_max": item["amount_max"],
                "book_unit": item["unit"],
            }
        )
    return rows


def export(db):
    names = {row["id"]: row["canonical_name"] for row in db["Ingredient"]}
    base_units = choose_base_units(db["RecipeItem"], names)
    links = sorted((x["ingredient_id"], x["feature_id"]) for x in db["IngredientFeatureLink"])
    return {
        "Category": db["Category"],
        "Ingredient": [{**row, "base_unit": base_units[row["id"]]} for row in db["Ingredient"]],
        "IngredientFeature": [
            {"id": FEATURE_IDS[name], "name": name, "kind": kind} for name, kind in FEATURES
        ],
        "IngredientFeatureLink": [
            {"id": i, "ingredient_id": ingredient, "feature_id": feature}
            for i, (ingredient, feature) in enumerate(links, 1)
        ],
        "Recipe": db["Recipe"],
        "RecipeItem": export_items(db, names, base_units),
    }


def main():
    db = load_json(EXPANDED)
    for recipe in db["Recipe"]:
        recipe["steps"] = remove_references(recipe["steps"])
    clear_lone_seasoning(db)
    drop_unused_ingredients(db)
    db = export(db)
    save_json(db, DATABASE)
    print_counts(db)


if __name__ == "__main__":
    main()
