"""Read every page of the scanned book with PaddleOCR-VL."""

import tempfile
from pathlib import Path

import pymupdf
from paddleocr import PaddleOCRVL

from lib.common import PADDLE_PAGES, PDF, render_page, write_text


def read_page(pipeline, page):
    with tempfile.TemporaryDirectory() as tmp:
        image = Path(tmp) / "page.png"
        image.write_bytes(render_page(page))
        blocks = [block.content for res in pipeline.predict(str(image)) for block in res["parsing_res_list"]]
    return "".join(f"{block}\n\n" for block in blocks)


def main():
    pipeline = PaddleOCRVL(pipeline_version="v1.6")
    PADDLE_PAGES.mkdir(parents=True, exist_ok=True)
    for n, page in enumerate(pymupdf.open(PDF)):
        out = PADDLE_PAGES / f"{n:04d}.txt"
        if out.exists():
            continue
        write_text(out, read_page(pipeline, page))
        print(f"page {n}")


if __name__ == "__main__":
    main()
