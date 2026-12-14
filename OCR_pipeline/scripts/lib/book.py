"""Structure of the book: chapters, headings, the index."""

import re
import unicodedata

from lib.common import BOOK_TEXT, INDEX, load_json, read_text

CHAPTERS = [
    "PRZEKĄSKI ZIMNE I GORĄCE",
    "ZUPY I DODATKI DO ZUP",
    "POTRAWY Z JAJ, MLEKA I SERA",
    "POTRAWY Z MĄKI I KASZ",
    "POTRAWY Z WARZYW",
    "POTRAWY Z RYB",
    "POTRAWY MIĘSNE",
    "POTRAWY PÓŁMIĘSNE",
    "POTRAWY Z DROBIU, PTACTWA DZIKIEGO I DZICZYZNY",
    "SOSY",
    "POTRAWY SŁODKIE I DESERY",
    "CIASTA",
    "NAPOJE",
    "PRZETWORY",
]

# The recipes start here, everything before is introduction and sample menus.
FIRST_HEADING = "KANAPKI"

UPPER = "A-ZĄĆĘŁŃÓŚŹŻ"
LOWER = "a-ząćęłńóśźż"
HEADING = re.compile(rf"^[{UPPER}][{UPPER} ,\-]{{3,}}$")


def normalize(text):
    """Lower case, no diacritics, single spaces. Only for comparing texts."""
    text = unicodedata.normalize("NFKD", text.lower().replace("ł", "l"))
    text = "".join(c for c in text if not unicodedata.combining(c))
    return re.sub(r"\s+", " ", text).strip()


def book_parts():
    """Cut the recipes and the analytical index out of the book's text."""
    text = read_text(BOOK_TEXT)
    start = text.find(f"\n{FIRST_HEADING}\n")
    index_start = text.rfind("Indeks analityczny")
    index_end = text.find("Indeks alfabetyczny", index_start)
    return text[start:index_start], text[index_start:index_end]


def load_index():
    """Recipe number -> (chapter, title, subheading)."""
    return {int(number): tuple(entry) for number, entry in load_json(INDEX).items()}


def book_order(recipe):
    """Sort key. Recipes with no number go after the one they follow in the text."""
    return recipe["number"] or recipe.get("after", 0), recipe["number"] is None
