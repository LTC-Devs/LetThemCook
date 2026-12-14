"""Split the book's text into recipes with a language model.

The model's answers are cached, keyed by the text of each question. The ids of recipes, and with them the corrections
in review.json, depend on the answers, so a change to the windows or the prompt means redoing the corrections.
"""

import hashlib
import json

import ollama

from lib.book import HEADING, book_parts, normalize
from lib.common import SPLIT, SPLIT_CACHE, load_json, save_json

MODEL = "qwen3-vl:8b-instruct"
WINDOW = 5000  # characters per question

PROMPT = """Below is OCR text from a Polish cookbook, category "{heading}". Split it into recipes.
A recipe has a title (often with a recipe number before or after it), an ingredient list (quantities separated by commas) and instructions.
OCR may have put these parts in a different order, split a title over several lines, or glued a title or number into the middle of the instructions. Reassemble each recipe.
Copy all text exactly as given: do not correct, translate, shorten or add anything. Split the ingredient list at the commas into separate items.
{ending}

Text:
"""
ENDING_MORE = 'If the text ends with an incomplete recipe (for example a title or ingredients without instructions), do not output it as a recipe: copy that final part exactly into "leftover".'
ENDING_LAST = 'This is the end of the category, so output every recipe and leave "leftover" empty.'

SCHEMA = {
    "type": "object",
    "required": ["recipes", "leftover"],
    "properties": {
        "recipes": {
            "type": "array",
            "items": {
                "type": "object",
                "required": ["number", "title", "ingredients", "instructions"],
                "properties": {
                    "number": {"type": ["integer", "null"]},
                    "title": {"type": "string"},
                    "ingredients": {"type": "array", "items": {"type": "string"}},
                    "instructions": {"type": "string"},
                },
            },
        },
        "leftover": {"type": "string"},
    },
}


def split_by_heading(text):
    """Returns the text as (heading, lines) pairs, and separately the tables as (heading, HTML) pairs."""
    sections, tables = [], []
    heading, lines = None, []
    new_heading = []  # a heading can take two lines
    for line in text.splitlines():
        line = line.strip()
        if line.startswith("<table"):
            tables.append((" ".join(new_heading) or heading, line))
        elif HEADING.match(line):
            new_heading.append(line)
        else:
            if new_heading:
                if lines:
                    sections.append((heading, lines))
                heading, lines, new_heading = " ".join(new_heading), [], []
            lines.append(line)
    if lines:
        sections.append((heading, lines))
    return sections, tables


def split_into_windows(lines):
    """Pack whole paragraphs into pieces of about WINDOW characters."""
    windows, current = [], ""
    for paragraph in "\n".join(lines).split("\n\n"):
        paragraph = paragraph.strip()
        if not paragraph:
            continue
        if current and len(current) + len(paragraph) > WINDOW:
            windows.append(current)
            current = ""
        current = f"{current}\n\n{paragraph}".strip()
    if current:
        windows.append(current)
    return windows


def ask(heading, text, last):
    key = hashlib.sha1(f"{heading}|{last}|{text}".encode()).hexdigest()[:16]
    cache = SPLIT_CACHE / f"{key}.json"
    if cache.exists():
        return load_json(cache)
    prompt = PROMPT.format(heading=heading, ending=ENDING_LAST if last else ENDING_MORE)
    response = ollama.chat(
        model=MODEL,
        format=SCHEMA,
        messages=[{"role": "user", "content": prompt + text}],
        options={"temperature": 0, "num_ctx": 12288, "num_predict": 6000},
    )
    answer = json.loads(response["message"]["content"])
    save_json(answer, cache)
    return answer


def is_altered(text, source):
    """True if the model changed the text instead of copying it."""
    text, source = normalize(text), normalize(source)
    if text in source:
        return False
    known = set(source.split())
    words = text.split()
    return sum(word in known for word in words) / len(words) < 0.95


def unsplit(heading, text, reason):
    return {
        "number": None,
        "title": "",
        "ingredients": [],
        "instructions": text,
        "sub": heading,
        "review": [reason],
    }


def split_section(heading, lines):
    recipes, leftover = [], ""
    windows = split_into_windows(lines)
    for i, window in enumerate(windows, 1):
        last = i == len(windows)
        text = f"{leftover}\n\n{window}".strip()
        try:
            answer = ask(heading, text, last)
        except (ollama.ResponseError, json.JSONDecodeError, KeyError) as err:
            print(f"  {heading}: window {i} failed ({err}), keeping the raw text")
            recipes.append(unsplit(heading, text, "model failed, raw text"))
            leftover = ""
            continue
        for recipe in answer["recipes"]:
            pieces = [*recipe["ingredients"], recipe["instructions"], recipe["title"]]
            altered = any(is_altered(piece, text) for piece in pieces)
            recipes.append({**recipe, "sub": heading, "review": ["text changed by model"] if altered else []})
        leftover = answer["leftover"].strip()
    if leftover:
        recipes.append(unsplit(heading, leftover, "unassigned text"))
    return recipes


def main():
    SPLIT_CACHE.mkdir(parents=True, exist_ok=True)
    text, _ = book_parts()
    sections, tables = split_by_heading(text)
    recipes = []
    for heading, lines in sections:
        recipes += split_section(heading, lines)
        print(f"{heading}: {len(recipes)} recipes so far")
    save_json({"recipes": recipes, "tables": tables}, SPLIT)
    print(f"{len(recipes)} recipes, {len(tables)} tables")


if __name__ == "__main__":
    main()
