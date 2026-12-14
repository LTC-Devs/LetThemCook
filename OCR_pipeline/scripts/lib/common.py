"""Paths and small helpers used by all the steps."""

import json
from functools import cache
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data"
OUTPUT = ROOT / "output"

PDF = DATA / "Kuchnia.pdf"
DICTIONARY = DATA / "pl_PL"  # .aff and .dic
REVIEW = DATA / "review.json"

PADDLE_PAGES = OUTPUT / "001_ocr_paddle"
QWEN_PAGES = OUTPUT / "002_ocr_qwen"
JUDGED_PAGES = OUTPUT / "003_judge"
JUDGE_CACHE = OUTPUT / "003_judge_cache"
JUDGE_REPORT = OUTPUT / "003_judge.tsv"
BOOK_TEXT = OUTPUT / "004_join.txt"
INDEX = OUTPUT / "005_index.json"
SPLIT = OUTPUT / "006_split.json"
SPLIT_CACHE = OUTPUT / "006_split_cache"
NUMBERED = OUTPUT / "007_numbers.json"
REVIEWED = OUTPUT / "008_review.json"
RECIPES = OUTPUT / "009_recipes.json"
NOTES = OUTPUT / "009_notes.json"
PARSED = OUTPUT / "010_parse.json"
INLINED = OUTPUT / "011_inline.json"
EXPANDED = OUTPUT / "012_components.json"
DATABASE = OUTPUT / "013_db.json"

DPI = 200


def read_text(path):
    return path.read_text(encoding="utf-8")


def write_text(path, text):
    path.write_text(text, encoding="utf-8")


def load_json(path):
    return json.loads(read_text(path))


def save_json(data, path):
    write_text(path, json.dumps(data, ensure_ascii=False, indent=1))


def render_page(page):
    """A PDF page as PNG bytes."""
    return page.get_pixmap(dpi=DPI).tobytes("png")


@cache
def polish_dictionary():
    from spylls.hunspell import Dictionary

    return Dictionary.from_files(str(DICTIONARY))


def print_counts(db):
    print(", ".join(f"{table}: {len(rows)}" for table, rows in db.items()))
