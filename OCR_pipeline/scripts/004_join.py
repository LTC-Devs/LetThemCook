"""Join the pages into one text."""

import re

from lib.book import LOWER
from lib.common import BOOK_TEXT, JUDGED_PAGES, read_text, write_text


def main():
    book = ""
    for path in sorted(JUDGED_PAGES.glob("*.txt")):
        text = read_text(path).strip()
        text = re.sub(r"\n+\s*\d{1,3}\s*$", "", text)  # page number
        if not text:
            continue
        if re.search(r"\w-$", book) and re.match(r"\w", text):
            book = book[:-1] + text  # a word hyphenated across the pages
        elif book and not re.search(r"[.!?:]$", book) and re.match(rf"[{LOWER}0-9(]", text):
            book += " " + text  # a sentence continues
        else:
            book += "\n\n" + text
    write_text(BOOK_TEXT, book.strip() + "\n")


if __name__ == "__main__":
    main()
