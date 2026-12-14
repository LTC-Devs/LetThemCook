"""Read every page of the scanned book a second time, with Qwen3-VL."""

import ollama
import pymupdf

from lib.common import PDF, QWEN_PAGES, render_page, write_text

MODEL = "qwen3-vl:8b-instruct"
PROMPT = (
    "Transcribe all text on this scanned Polish cookbook page exactly as printed, in reading order. "
    "Keep Polish diacritics, numbers, units and punctuation exactly. "
    "Do not correct, translate or add anything. Plain text only, no markdown. "
    "Separate blocks (title, ingredients, paragraphs) with a blank line. "
)


def transcribe(image, **options):
    response = ollama.chat(
        model=MODEL,
        think=False,
        messages=[{"role": "user", "content": PROMPT, "images": [image]}],
        options={"num_ctx": 16384, "num_predict": 8192, **options},
    )
    return response["message"]["content"]


def read_page(page):
    # no text in the PDF's own text layer means the page is blank
    if len(page.get_text().strip()) < 10:
        return ""
    image = render_page(page)
    try:
        return transcribe(image, temperature=0)
    except ollama.ResponseError:
        # the model got stuck repeating itself
        return transcribe(image, temperature=0.3, repeat_penalty=1.1)


def main():
    QWEN_PAGES.mkdir(parents=True, exist_ok=True)
    for n, page in enumerate(pymupdf.open(PDF)):
        out = QWEN_PAGES / f"{n:04d}.txt"
        if out.exists():
            continue
        try:
            text = read_page(page)
        except ollama.ResponseError as err:
            print(f"page {n}: failed ({err})")
            continue
        write_text(out, text)
        print(f"page {n}" if text.strip() else f"page {n}: blank")


if __name__ == "__main__":
    main()
