"""Apply the corrections made by hand for this book, saved in data/review.json.

For a new run, step 8 is done by hand instead, see 008_review_manual_instructions.txt.
"""

import hashlib

from lib.book import book_order, normalize
from lib.common import NUMBERED, REVIEW, REVIEWED, load_json, save_json

FIELDS = ("number", "title", "ingredients", "instructions", "intro", "heading")


def recipe_id(recipe):
    text = f"{normalize(recipe['title'])}|{normalize(recipe['instructions'])[:300]}"
    return hashlib.sha1(text.encode()).hexdigest()[:8]


def assign_ids(recipes):
    ids = set()
    for recipe in recipes:
        recipe["id"] = recipe_id(recipe)
        while recipe["id"] in ids:
            recipe["id"] += "+"
        ids.add(recipe["id"])
    return ids


def apply_fixes(recipes, fixes):
    corrected = []
    for recipe in recipes:
        fix = fixes.get(recipe["id"])
        if fix is not None:
            if "drop" in fix:
                continue
            recipe.update({field: fix[field] for field in FIELDS if field in fix})
            recipe["review"] = fix.get("review", [])
            recipe["reviewed"] = True
        corrected.append(recipe)
    return corrected


def added_recipe(key, fix):
    return {
        "number": None,
        "title": "",
        "ingredients": [],
        "instructions": "",
        "sub": None,
        "after": 0,
        "review": [],
        **fix,
        "id": key,
        "reviewed": True,
    }


def main():
    recipes = load_json(NUMBERED)
    if REVIEW.exists():
        fixes = load_json(REVIEW)
    else:
        print("data/review.json not found, no corrections applied")
        fixes = {}

    ids = assign_ids(recipes)
    unused = [key for key in fixes if key not in ids and not key.startswith("+")]
    if unused:
        print(f"{len(unused)} corrections match no recipe: {unused[:10]}")

    recipes = apply_fixes(recipes, fixes)
    recipes += [added_recipe(key, fix) for key, fix in fixes.items() if key.startswith("+")]
    recipes.sort(key=book_order)

    # added recipes go under the same heading as the next one
    heading = None
    for recipe in reversed(recipes):
        if recipe["sub"] is None and recipe["id"].startswith("+"):
            recipe["sub"] = heading
        heading = recipe["sub"] or heading

    save_json(recipes, REVIEWED)
    print(f"{len(fixes)} corrections, {len(recipes)} recipes")


if __name__ == "__main__":
    main()
