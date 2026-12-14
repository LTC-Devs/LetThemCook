"""Copy in the recipes that others refer to ("przyrządzić sos majonezowy (przepis 1040)")."""

import copy
import re

from lib.book import UPPER
from lib.common import EXPANDED, INLINED, load_json, save_json
from lib.ingredients import IngredientTable, canonical_names
from lib.items import collect_items, items_by_recipe, last_alternative, renumber_alternatives, scale_amounts
from rules.components import ALWAYS_WHOLE, COMPONENTS, METHOD, PRODUCES, REPLACEABLE, SAUCES, SCALE, WHOLE

# Recipes copied in can refer to further ones, up to this many levels.
MAX_DEPTH = 6

SENTENCE_END = re.compile(rf"(?<=[.;])\s+(?=[{UPPER}])")
REFERENCE = re.compile(
    r"\s*\(?(?:(?:w sposób podany|przyrządzon\w*|przygotowan\w*)\s+)?(?:(?:dalej|według|wg|jak w)\s+)*"
    r"przepis\w*\s+(\d{1,4})((?:\s*(?:,|i|lub|albo|—|-)\s*\d{1,4})*)\)?"
)
# Serving suggestions and the like, where the other recipe isn't part of this one.
SUGGESTION = re.compile(
    r"^(?:Podawać|Podać|Osobno|Można|Zamiast|Smaczn|Do\b|Sposób|W ten sposób|Tak samo|Oddzielnie|Jako|"
    r"Doskonał|Takie same|Również|Ten sam|Przybrać)|\bmożna\b|\bpodawać\b|\bpodać\b",
    re.IGNORECASE,
)
VERB = r"(?:przyrządzić|przygotować|ugotować|usmażyć|upiec|sporządzić|wykonać|zagnieść|postępować|postąpić)"
TRIVIAL = re.compile(
    r"^(?:Przyrządzić|Przygotować|Ugotować|Sporządzić|Sklarować|Usmażyć|Upiec|Zagnieść|Dalej|Następnie)\b"
)


def remove_reference(sentence):
    text = REFERENCE.sub("", sentence, count=1)
    text = re.sub(r"\s+([,.;:])", r"\1", text).strip(" ,")
    return re.sub(r"\(\s*\)", "", text).strip()


def says_nothing(sentence):
    """True for what is left of a sentence like "Przyrządzić sos (przepis 1040)"."""
    short = len(re.findall(r"\w+", sentence)) <= 4
    return short and (TRIVIAL.match(sentence) or re.search(rf"\b{VERB}\b", sentence, re.IGNORECASE))


class Expander:
    def __init__(self, db):
        self.db = db
        self.ingredients = IngredientTable(db)
        self.recipes = {int(r["source_number"]): r for r in db["Recipe"]}
        self.items = items_by_recipe(db)
        self.categories = {c["id"]: c["name"] for c in db["Category"]}
        # what gets copied is always the recipe as it was before this step
        self.source_steps = {number: list(r["steps"]) for number, r in self.recipes.items()}
        self.source_items = {n: copy.deepcopy(self.items[r["id"]]) for n, r in self.recipes.items()}

    def run(self):
        for number in self.recipes:
            self.expand(number)
        for number, recipe in self.recipes.items():
            self.add_sauces(number)
            renumber_alternatives(self.items[recipe["id"]])
        collect_items(self.db, self.items)

    def count_references(self):
        return sum(bool(REFERENCE.search(step)) for r in self.recipes.values() for step in r["steps"])

    def expand(self, number):
        recipe = self.recipes[number]
        # (text, True if only the steps of further recipes should be copied)
        steps = [(step, False) for step in recipe["steps"]]
        copied = set()
        for _ in range(MAX_DEPTH):
            expanded = self.expand_steps(number, steps, copied)
            if expanded is None:
                break
            steps = expanded
        recipe["steps"] = [text for text, _ in steps if text.strip()]

    def expand_steps(self, number, steps, copied):
        """One level of references written out, or None if there are none."""
        result, found = [], False
        for step, steps_only in steps:
            sentences = []
            for sentence in SENTENCE_END.split(step):
                m = REFERENCE.search(sentence)
                part = m and self.part_to_copy(number, sentence, m)
                if not part:
                    sentences.append(sentence)
                    continue

                found = True
                source = int(m[1])
                key = (source, tuple(part.steps or ()))
                if key not in copied:
                    copied.add(key)
                    if sentences:
                        result.append((" ".join(sentences), steps_only))
                        sentences = []
                    present = {text for text, _ in result + steps}
                    with_items = part.kind == "component" and not steps_only
                    for text in self.select_steps(source, part):
                        if text not in present:
                            result.append((text, not with_items))
                    if with_items:
                        self.copy_items(number, source, part)

                rest = remove_reference(sentence)
                if rest and not says_nothing(rest):
                    sentences.append(rest if sentences else rest[0].upper() + rest[1:])
            if sentences:
                result.append((" ".join(sentences), steps_only))
        return result if found else None

    def part_to_copy(self, number, sentence, reference):
        """Which part of the recipe a sentence refers to should be copied, None to leave the sentence as it is."""
        source, several = int(reference[1]), reference[2]
        if several or source not in self.recipes or source == number:
            return None
        before = sentence[: reference.start()]
        suggestion = SUGGESTION.search(before)

        part = COMPONENTS.get(source)
        if isinstance(part, list):
            part = next((p for pattern, p in part if re.search(pattern, sentence)), None)
        category = self.categories[self.recipes[source]["category_id"]]
        if not part and ALWAYS_WHOLE.match(category) and not suggestion:
            part = WHOLE

        # "Przyrządzić według przepisu 669", without saying what: the recipe has its own ingredients
        what = re.sub(rf"^.*?\b{VERB}\b", "", before, flags=re.IGNORECASE).strip(" ,")
        is_method = re.fullmatch(r"(?:dalej|i|jak|,|\s)*", what, re.IGNORECASE) or re.search(
            r"\b(?:dalej|następnie)\s*$", before, re.IGNORECASE
        )
        if part:
            if part == WHOLE and is_method and re.match(rf"^\s*(?:\w+\s+)?{VERB}\b", before, re.IGNORECASE):
                return METHOD
            return None if part.kind == "text" else part
        return METHOD if is_method and not suggestion else None

    def select_steps(self, source, part):
        steps = self.source_steps[source]
        return [steps[i] for i in part.steps if i < len(steps)] if part.steps else steps

    def select_items(self, source, part):
        wanted = part.items or {}
        if wanted.get("none"):
            return []
        selected = []
        for item in self.source_items[source]:
            name, group = self.ingredients.name_of(item), item["group"]
            listed = group in wanted.get("groups", ()) or name in wanted.get("canon_in", ())
            if not listed and ("groups" in wanted or "canon_in" in wanted):
                continue
            if group in wanted.get("groups_not", ()) or name in wanted.get("canon_not", ()):
                continue
            if any(word in item["original"] for word in wanted.get("orig_not", ())):
                continue
            selected.append(item)
        return selected

    def copy_items(self, number, source, part):
        recipe, source_recipe = self.recipes[number], self.recipes[source]
        items = self.items[recipe["id"]]
        present = {self.ingredients.name_of(item) for item in items}

        # "1/4 l majonezu" on the list is replaced by what the mayonnaise is made of
        product = PRODUCES.get(source) or next(iter(canonical_names(source_recipe["name"])), None)
        replaced = []
        if product and REPLACEABLE.match(product):
            replaced = [item for item in items if self.ingredients.name_of(item) == product]
        for item in replaced:
            items.remove(item)

        groups = (part.items or {}).get("groups") or [None]
        group = groups[0] or source_recipe["name"].lower()
        offset = last_alternative(items)
        for item in self.select_items(source, part):
            if not replaced and self.ingredients.name_of(item) in present:
                continue
            item = {**item, "group": group}
            if item["alternative_group"]:
                item["alternative_group"] += offset
            if (number, source) in SCALE:
                scale_amounts(item, SCALE[number, source])
            items.append(item)

    def add_sauces(self, number):
        """Write in the sauces that are on the ingredient list but never explained."""
        recipe = self.recipes[number]
        items, steps = self.items[recipe["id"]], recipe["steps"]
        for item in list(items):
            name = self.ingredients.name_of(item)
            if name not in SAUCES or item["group"] or item["alternative_group"]:
                continue
            source, used_in = SAUCES[name]
            if source == number:
                continue
            items.remove(item)
            sauce_steps = self.source_steps[source]
            if any(step in steps for step in sauce_steps):
                continue
            group = self.recipes[source]["name"].lower()
            items += [{**sauce_item, "group": group} for sauce_item in self.source_items[source]]
            position = next((i for i, step in enumerate(steps) if re.search(used_in, step, re.IGNORECASE)), 0)
            steps[position:position] = sauce_steps


def main():
    db = load_json(INLINED)
    expander = Expander(db)
    expander.run()
    save_json(db, EXPANDED)
    print(f"{len(db['RecipeItem'])} items, {expander.count_references()} references left as text")


if __name__ == "__main__":
    main()
