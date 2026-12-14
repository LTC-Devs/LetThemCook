"""Canonical ingredients."""

import re

from lib.parsing import split_top_level
from rules.ingredients import FEATURES, NOT_FOOD, RULES, VAGUE

RULES = [(name, features, re.compile(pattern)) for name, features, pattern in RULES]
FEATURE_IDS = {name: i for i, (name, _) in enumerate(FEATURES, 1)}

INGREDIENT_FEATURES = {name: features for name, features, _ in reversed(RULES)}

# Leftovers of split lines that name no ingredient.
SKIP = re.compile(
    r"^(?:z kością|z konserwy|ok\.?|\)|\(ok\.?|peklowana|gotowana|innego ostrego|innego żółtego|innej białej.*"
    r"|do oszczania|szczy|i|z|lub|albo|inny|innego|innych|świeżego|świeżych|gotowanej|gotowanego|duszonego"
    r"|mrożonego|mrożonych|mieszanych|pieczonego|z serem|z mięsem|z drobiu|z szynką|podrobami|lub kiełbasą"
    r"|polędwicą|lub łososiem|i śmietany|i mleka|i wody|i majonezu|i zielonej pietruszki|świeży|siekanej"
    r"|siekana|mniejsze|białych|sok i)$"
)
PURPOSE = re.compile(
    r"\s+(?:do|na) (?:smażenia|odsmażania|formy|polania|posmarowania|smarowania|posypania|posypywania"
    r"|podsypania|podsypywania|wyrabiania|pieczenia|ryżu|makaronu|ciasta|rondla|zapiekania|skropienia"
    r"|przełożenia|przekładania|nadziania|nadziewania|przybrania|wysypania|duszenia|obgotowywania|śmietany"
    r"|grzanki|karmel|blachy)\b.*$|\s+ze śmietaną$"
)
BONE = re.compile(r"\s*\(?\b(?:z ko[śs][cć]i?ą|bez ko[śs]ci|z ko[śs]ćmi)\)?")
PARENTHESES = re.compile(r"\s*\([^)]*\)?")


def match_rule(text):
    """Canonical name for one ingredient, NOT_FOOD, or None if no rule matches."""
    text = BONE.sub("", text).strip()
    without_purpose = PURPOSE.sub("", text)
    for variant in (PARENTHESES.sub("", without_purpose).strip(), without_purpose.strip(), text):
        if not variant:
            continue
        for name, _, pattern in RULES:
            if pattern.search(variant):
                # "sera (twarogu)", "papryki (strąki)": the parentheses say which one it is
                if name in ("ser żółty", "papryka mielona") and variant != text:
                    break
                return name
    return None


def canonical_names(text):
    """Canonical ingredients in a text like "ziela angielskiego i pieprzu".

    The list is empty for things that aren't food and [None] if no rule matches.
    """
    text = re.sub(r"\s+", " ", text.lower()).strip(" .,;")
    if not text or SKIP.match(text):
        return []

    parts = [p for half in split_top_level(text, " i ") for p in split_top_level(half, " oraz ") if p.strip()]
    if len(parts) > 1:
        if parts[0].strip() == "sok" and "cytryn" in text:  # "sok i skórka z cytryny"
            parts[0] = "sok z cytryny"
        names = [match_rule(p) for p in parts]
        if all(name and name not in VAGUE for name in names) and len(set(names)) == len(names):
            return names

    name = match_rule(text)
    return [] if name == NOT_FOOD else [name]


class IngredientTable:
    """The Ingredient rows of the database. Rows are added when an ingredient is first asked for."""

    def __init__(self, db):
        self.rows = db["Ingredient"]
        self.links = db["IngredientFeatureLink"]
        self.ids = {row["canonical_name"]: row["id"] for row in self.rows}
        self.names = {row["id"]: row["canonical_name"] for row in self.rows}

    def id_of(self, name):
        if name not in self.ids:
            self._add(name)
        return self.ids[name]

    def name_of(self, item):
        return self.names[item["ingredient_id"]]

    def _add(self, name):
        new_id = len(self.rows) + 1
        self.rows.append({"id": new_id, "canonical_name": name, "base_unit": None})
        self.ids[name] = new_id
        self.names[new_id] = name
        for feature in INGREDIENT_FEATURES[name]:
            self.links.append(
                {"id": len(self.links) + 1, "ingredient_id": new_id, "feature_id": FEATURE_IDS[feature]}
            )
