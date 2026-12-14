"""Recipe items, the rows that link a recipe to its ingredients."""

from collections import Counter, defaultdict


def items_by_recipe(db):
    items = defaultdict(list)
    for item in db["RecipeItem"]:
        items[item["recipe_id"]].append(item)
    return items


def collect_items(db, items):
    """Put the items back in the database, in recipe order and with new ids."""
    rows = [(recipe["id"], item) for recipe in db["Recipe"] for item in items.get(recipe["id"], [])]
    db["RecipeItem"] = [{**item, "id": i, "recipe_id": recipe} for i, (recipe, item) in enumerate(rows, 1)]


def last_alternative(items):
    return max((item["alternative_group"] or 0 for item in items), default=0)


def scale_amounts(item, factor):
    if item["amount"] is not None:
        item["amount"] = round(item["amount"] * factor, 3)
        item["amount_max"] = item["amount_max"] and round(item["amount_max"] * factor, 3)


def renumber_alternatives(items):
    """Number a recipe's alternative groups 1, 2, ... and dissolve those with only one option left."""
    sizes = Counter(item["alternative_group"] for item in items)
    for item in items:
        if sizes[item["alternative_group"]] < 2:
            item["alternative_group"] = None
    groups = sorted({item["alternative_group"] for item in items if item["alternative_group"]})
    for item in items:
        if item["alternative_group"]:
            item["alternative_group"] = groups.index(item["alternative_group"]) + 1
