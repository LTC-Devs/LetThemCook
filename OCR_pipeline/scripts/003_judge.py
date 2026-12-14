"""Merge the two OCR readings of each page.

Paddle's reading is the base. Where Qwen's differs, plain misspellings are fixed with a dictionary and the rest is
settled by a vision model that looks at the page.
"""

import difflib
import json
import re
from collections import Counter
from dataclasses import dataclass

import ollama
import pymupdf

from lib.common import (
    JUDGE_CACHE,
    JUDGE_REPORT,
    JUDGED_PAGES,
    PADDLE_PAGES,
    PDF,
    QWEN_PAGES,
    load_json,
    polish_dictionary,
    read_text,
    render_page,
    save_json,
    write_text,
)

# Tried in this order: (model, thinking, token limit, name in the report)
JUDGES = [
    ("qwen3-vl:8b", True, 6000, "thinking"),
    ("qwen3-vl:8b-instruct", False, 4000, "instruct"),
]
BATCH = 5  # differences per question
CONTEXT = 6  # words shown on each side of a difference

WORD = re.compile(r"[\w/—–-]+")

PROMPT = """This is a scanned page from a Polish cookbook. Two OCR programs read it and disagree in the places listed below.
Each item shows the surrounding text, with the disputed part written as [[A: ... | B: ...]]. An empty side means that program found nothing there.
Look at the page image and decide, for each item, what is actually printed:
- "A" if version A is exactly what is printed,
- "B" if version B is exactly what is printed,
- "C" if neither is.
Put the exact printed text in "text" (for A or B, copy that version; empty if nothing is printed there).
Judge only by what is printed on the page, not by what would make more sense. Keep Polish diacritics, numbers and punctuation exactly.

"""

SCHEMA = {
    "type": "object",
    "required": ["answers"],
    "properties": {
        "answers": {
            "type": "array",
            "items": {
                "type": "object",
                "required": ["id", "choice", "text"],
                "properties": {
                    "id": {"type": "integer"},
                    "choice": {"type": "string", "enum": ["A", "B", "C"]},
                    "text": {"type": "string"},
                },
            },
        }
    },
}


@dataclass
class Difference:
    id: int
    start: int  # position in Paddle's text
    end: int
    paddle: str
    qwen: str
    before: str
    after: str


def clean(text):
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"(\w)-\s+(\w)", r"\1\2", text)  # words hyphenated at the end of a line
    return re.sub(r"\.{3,}", " ", text)


def char_span(tokens, text, first, last):
    """Where tokens[first:last] are in the text."""
    if first < last:
        return tokens[first].start(), tokens[last - 1].end()
    position = tokens[first].start() if first < len(tokens) else len(text)
    return position, position


def is_misspelling(paddle, qwen):
    """True if Qwen has a real word where Paddle has something close to it that isn't one."""
    if not (paddle.isalpha() and qwen.isalpha()):
        return False
    dictionary = polish_dictionary()
    similarity = difflib.SequenceMatcher(None, paddle.lower(), qwen.lower()).ratio()
    return not dictionary.lookup(paddle) and dictionary.lookup(qwen) and similarity > 0.6


def compare(paddle_text, qwen_text):
    """Returns the misspellings and the remaining differences."""
    paddle, qwen = list(WORD.finditer(paddle_text)), list(WORD.finditer(qwen_text))
    matcher = difflib.SequenceMatcher(
        None, [m.group() for m in paddle], [m.group() for m in qwen], autojunk=False
    )
    misspellings, differences = [], []
    for op, i1, i2, j1, j2 in matcher.get_opcodes():
        if op == "equal":
            continue
        start, end = char_span(paddle, paddle_text, i1, i2)
        qwen_start, qwen_end = char_span(qwen, qwen_text, j1, j2)
        diff = Difference(
            id=len(differences) + 1,
            start=start,
            end=end,
            paddle=paddle_text[start:end],
            qwen=qwen_text[qwen_start:qwen_end],
            before=" ".join(m.group() for m in paddle[max(0, i1 - CONTEXT) : i1]),
            after=" ".join(m.group() for m in paddle[i2 : i2 + CONTEXT]),
        )
        single_words = op == "replace" and i2 - i1 == 1 and j2 - j1 == 1
        if single_words and is_misspelling(diff.paddle, diff.qwen):
            misspellings.append(diff)
        else:
            differences.append(diff)
    return misspellings, differences


def ask(image, differences, model, think, max_tokens):
    listing = "\n".join(
        f"{d.id}. ...{d.before} [[A: {d.paddle} | B: {d.qwen}]] {d.after}..." for d in differences
    )
    response = ollama.chat(
        model=model,
        think=think,
        format=SCHEMA,
        messages=[{"role": "user", "content": PROMPT + listing, "images": [image]}],
        options={"temperature": 0, "num_ctx": 16384, "num_predict": max_tokens},
    )
    return json.loads(response["message"]["content"])["answers"]


def judge_batch(image, differences):
    for model, think, max_tokens, name in JUDGES:
        try:
            return [{**answer, "by": name} for answer in ask(image, differences, model, think, max_tokens)]
        except (ollama.ResponseError, ValueError, KeyError) as err:
            print(f"  {model} failed: {err}")
    return None


def judge(page, differences, cache):
    """The model's answers by difference id. Incomplete answers are not cached, so the next run tries again."""
    if cache.exists():
        answers = load_json(cache)
    else:
        image = render_page(page)
        batches = [differences[i : i + BATCH] for i in range(0, len(differences), BATCH)]
        results = [judge_batch(image, batch) for batch in batches]
        answers = [answer for result in results if result for answer in result]
        if None not in results:
            save_json(answers, cache)
    return {answer["id"]: answer for answer in answers}


class Report:
    def __init__(self, file):
        self.file = file
        self.verdicts = Counter()

    def add(self, page, paddle="", qwen="", verdict="", result="", by=""):
        row = [str(page), paddle, qwen, verdict, result, by]
        self.file.write("\t".join(re.sub(r"\s+", " ", cell) for cell in row) + "\n")
        self.verdicts[verdict] += 1


def merge_page(n, page, report):
    raw = read_text(PADDLE_PAGES / f"{n:04d}.txt")
    if "<table" in raw:
        report.add(n, verdict="table", by="skipped")
        print(f"page {n}: table, left as it is")
        return raw

    text = clean(raw)
    if len(text.strip()) < 5:
        return ""
    qwen_file = QWEN_PAGES / f"{n:04d}.txt"
    qwen_text = clean(read_text(qwen_file)) if qwen_file.exists() else ""
    misspellings, differences = compare(text, qwen_text)

    edits = []
    for d in misspellings:
        edits.append((d.start, d.end, d.qwen))
        report.add(n, d.paddle, d.qwen, "auto-fixed", d.qwen, "dictionary")

    answers = judge(page, differences, JUDGE_CACHE / f"{n:04d}.json") if differences else {}
    for d in differences:
        answer = answers.get(d.id)
        if not answer:
            report.add(n, d.paddle, d.qwen, "unjudged", d.paddle.strip(), "-")
            continue
        result = answer["text"]
        if answer["choice"] != "A" and result != d.paddle:
            if d.start == d.end:  # Paddle has nothing here, so there's no space either
                result = f"{result} " if d.start < len(text) else f" {result}"
            edits.append((d.start, d.end, result))
        report.add(n, d.paddle, d.qwen, answer["choice"], result.strip(), answer.get("by", "thinking"))

    for start, end, replacement in sorted(edits, reverse=True):
        text = text[:start] + replacement + text[end:]
    print(f"page {n}: {len(differences)} judged, {len(edits)} changed")
    return text


def main():
    JUDGED_PAGES.mkdir(parents=True, exist_ok=True)
    JUDGE_CACHE.mkdir(parents=True, exist_ok=True)
    doc = pymupdf.open(PDF)
    with open(JUDGE_REPORT, "w", encoding="utf-8") as f:
        f.write("page\tpaddle\tqwen\tverdict\tresult\tby\n")
        report = Report(f)
        for path in sorted(PADDLE_PAGES.glob("*.txt")):
            n = int(path.stem)
            write_text(JUDGED_PAGES / path.name, merge_page(n, doc[n], report))
    print(dict(report.verdicts))


if __name__ == "__main__":
    main()
