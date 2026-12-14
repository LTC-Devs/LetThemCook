"""Write out the recipes that are another recipe with changes ("Przyrządzić według przepisu 529")."""

import copy
import re

from lib.book import UPPER
from lib.common import INLINED, PARSED, load_json, save_json
from lib.ingredients import IngredientTable, canonical_names
from lib.items import collect_items, items_by_recipe, last_alternative, renumber_alternatives, scale_amounts
from lib.parsing import AMOUNT, parse_amount, parse_item, split_line, vague_unit
from rules.variants import VARIANTS

ACCORDING_TO = r"(?:według|wg|jak w)\s+przepis\w*\s+"
REFERENCE = re.compile(rf"{ACCORDING_TO}(\d+)|\(przepis\w* (\d+)\)")
BARE_INSTRUCTION = re.compile(r"(?:Przyrządzić|Przygotować|Ugotować|Suszyć|Dalej)")
WHOLE_LINE = r".*"


def remove_references(steps, numbers):
    """Remove "według przepisu N", and whole sentences that say nothing else."""
    numbers = "|".join(map(str, numbers))
    cleaned = []
    for step in steps:
        sentences = []
        for sentence in re.split(rf"(?<=\.)\s+(?=[{UPPER}])", step):
            sentence = re.sub(rf"\s*\((?:{ACCORDING_TO}|przepis\w*\s+)(?:{numbers})\)", "", sentence)
            sentence = re.sub(rf",?\s*(?:dalej\s+)?{ACCORDING_TO}(?:{numbers})\b", "", sentence)
            sentence = re.sub(r"\s+([,.])", r"\1", sentence).strip()
            bare = len(re.findall(r"\w+", sentence)) <= 4 and BARE_INSTRUCTION.match(sentence)
            if sentence and not bare:
                sentences.append(sentence[0].upper() + sentence[1:])
        if sentences:
            cleaned.append(" ".join(sentences))
    return cleaned


class Inliner:
    def __init__(self, db):
        self.db = db
        self.ingredients = IngredientTable(db)
        self.recipes = {int(r["source_number"]): r for r in db["Recipe"]}
        self.items = items_by_recipe(db)
        self.done = {}

    def run(self):
        for number in VARIANTS:
            self.resolve(number)
        for number, (items, steps) in self.done.items():
            recipe = self.recipes[number]
            recipe["steps"] = steps
            self.items[recipe["id"]] = items
        collect_items(self.db, self.items)

    def resolve(self, number):
        """Copies of the recipe's items and steps, with the recipes it is based on written in."""
        if number in VARIANTS:
            if number not in self.done:
                self.done[number] = self.write_out(number, VARIANTS[number])
            return copy.deepcopy(self.done[number])
        recipe = self.recipes[number]
        return copy.deepcopy((self.items[recipe["id"]], recipe["steps"]))

    def write_out(self, number, spec):
        recipe_steps = self.recipes[number]["steps"]
        base = spec.get("base") or [(self.referenced_recipe(recipe_steps), None, None)]
        own_steps = self.own_steps(recipe_steps, base, spec)
        if "own" not in base:
            base = ["own", *base] if spec.get("own_first") else [*base, "own"]

        items, steps = [], list(spec.get("note", []))
        for part in base:
            if part == "own":
                steps += own_steps
                continue
            base_number, step_slice, keep = part
            base_items, base_steps = self.resolve(base_number)
            steps += base_steps[step_slice] if step_slice else base_steps
            offset = last_alternative(items)
            for item in base_items:
                if self.is_dropped(item, spec, keep):
                    continue
                if item["alternative_group"]:
                    item["alternative_group"] += offset
                items.append(item)

        for old, new in spec.get("step_edits", ()):
            steps = [step.replace(old, new) for step in steps]
        self.swap(items, spec.get("swap", ()))
        self.change_amounts(items, spec)
        self.add_items(items, spec)
        items = self.remove_repeated_options(items)
        renumber_alternatives(items)
        return items, steps

    @staticmethod
    def referenced_recipe(steps):
        m = REFERENCE.search(" ".join(steps))
        return int(m[1] or m[2])

    @staticmethod
    def own_steps(steps, base, spec):
        if "own" in spec:
            return spec["own"]
        steps = remove_references(steps, [part[0] for part in base if part != "own"])
        if spec.get("skip_first"):
            return steps[1:]
        if "first_own" in spec:
            return [spec["first_own"], *steps[1:]]
        return steps

    def is_dropped(self, item, spec, keep):
        name = self.ingredients.name_of(item)
        return (
            name in spec.get("drop", ())
            or item["group"] in spec.get("drop_groups", ())
            or (keep and not keep(item, name))
        )

    def swap(self, items, swaps):
        swapped = set()
        for old, new, replacements in swaps:
            for item in items:
                if self.ingredients.name_of(item) != old or id(item) in swapped:
                    continue
                swapped.add(id(item))
                item["ingredient_id"] = self.ingredients.id_of(new)
                for pattern, replacement in replacements:
                    item["original"] = re.sub(pattern, replacement, item["original"], count=1)
                new_line = any(pattern == WHOLE_LINE for pattern, _ in replacements)
                if new_line and AMOUNT.match(item["original"]):
                    item["amount"], item["amount_max"], item["unit"], _ = parse_amount(item["original"])

    def change_amounts(self, items, spec):
        scale = spec.get("scale", {})
        amounts = spec.get("amounts", {})
        for item in items:
            name = self.ingredients.name_of(item)
            factor = scale.get(name) if isinstance(scale, dict) else scale
            if factor:
                scale_amounts(item, factor)
            if name in amounts:
                item["amount"], item["amount_max"], item["original"] = amounts[name]

    def add_items(self, items, spec):
        new_group = last_alternative(items) + 1
        for line in spec.get("add", ()):
            items += self.parse(line, new_group)
        for name, line in spec.get("alternatives", ()):
            target = next(item for item in items if self.ingredients.name_of(item) == name)
            if not target["alternative_group"]:
                target["alternative_group"] = last_alternative(items) + 1
            for item in self.parse(line):
                item["alternative_group"] = target["alternative_group"]
                item["group"] = target["group"]
                items.append(item)

    def parse(self, line, alternative_group=None):
        items = []
        for text in split_line(line):
            _, optional, options = parse_item(text)
            found = [
                (low, high, unit, name)
                for low, high, unit, option in options
                for name in canonical_names(option)
                if name
            ]
            for low, high, unit, name in found:
                if low is None and not unit:
                    unit = vague_unit(text, name)
                items.append(
                    {
                        "ingredient_id": self.ingredients.id_of(name),
                        "amount": low,
                        "amount_max": high,
                        "unit": unit,
                        "group": None,
                        "alternative_group": alternative_group if len(found) > 1 else None,
                        "is_optional": optional,
                        "original": text,
                    }
                )
        return items

    @staticmethod
    def remove_repeated_options(items):
        """After a swap "wieprzowina lub cielęcina" can be the same thing twice."""
        seen, kept = set(), []
        for item in items:
            key = (item["ingredient_id"], item["group"], item["alternative_group"], item["original"])
            if not item["alternative_group"] or key not in seen:
                kept.append(item)
            seen.add(key)
        return kept


def main():
    db = load_json(PARSED)
    Inliner(db).run()
    save_json(db, INLINED)
    print(f"{len(VARIANTS)} recipes written out, {len(db['RecipeItem'])} items")


if __name__ == "__main__":
    main()
