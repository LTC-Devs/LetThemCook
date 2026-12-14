"""Read the analytical index of the book: the chapter, title and subheading of each recipe number."""

import bisect
import re

from lib.book import CHAPTERS, HEADING, UPPER, book_parts, normalize
from lib.common import INDEX, save_json


def squash(text):
    return normalize(text).replace(" ", "")


def find_chapter(line):
    """The chapter a heading names, if any. Headings can have OCR errors or extra words at the end."""
    for chapter in CHAPTERS:
        if squash(line).startswith(squash(chapter)[:12]):
            return chapter
    return None


def split_entries(text, last):
    """Split "kapuśniak 208 grochówka 210" into (number, title) pairs.

    `last` is the highest number so far. Numbers much further on are part of a title ("syrop 2 stopnia 1365").
    """
    start = 0
    for m in re.finditer(r"\d{1,4}(?=\s+[^\W\d_„\"]|$)", text):
        number = int(m.group())
        if m.end() == len(text) or 0 < number - last <= 5:
            yield number, text[start : m.start()].strip(" .")
            start, last = m.end(), number


def parse_index(text):
    entries = {}
    first_numbers = []  # (first number under a subheading, subheading)
    chapter = subheading = None
    new_subheading = False
    unfinished = ""

    for line in text.splitlines():
        line = line.strip()
        if not line:
            continue

        if HEADING.match(line):
            found = find_chapter(line)
            # Chapters only move forward: "SOSY DO POTRAW SŁODKICH" comes after SOSY and isn't that chapter again.
            if found and (chapter is None or CHAPTERS.index(found) > CHAPTERS.index(chapter)):
                chapter = found
                subheading = line if squash(line) != squash(chapter) else None
                new_subheading = True
            elif squash(line) != squash(chapter or ""):
                subheading = line
                new_subheading = True
            continue

        entry = f"{unfinished} {line}".strip()
        if chapter and re.search(r"[\s.]\d{1,4}$", entry):
            unfinished = ""
            heading = re.match(rf"^([{UPPER} ,\-]{{4,}})\s+", entry)
            if heading:
                subheading = heading[1].strip()
                new_subheading = True
                entry = entry[heading.end() :]
            for number, title in split_entries(entry, max(entries, default=0)):
                entries.setdefault(number, (chapter, title, subheading))
                if new_subheading:
                    first_numbers.append((number, subheading))
                    new_subheading = False
        elif not line.startswith(("*", "Patrz")):
            unfinished = entry

    # The OCR mixed up the order of lines on some pages, so go by the numbers.
    first_numbers.sort(key=lambda x: x[0])
    numbers = [number for number, _ in first_numbers]
    for number, (chapter, title, _) in entries.items():
        i = bisect.bisect_right(numbers, number) - 1
        entries[number] = (chapter, title, first_numbers[i][1] if i >= 0 else None)
    return entries


def main():
    _, index = book_parts()
    entries = parse_index(index)
    save_json(entries, INDEX)
    print(f"{len(entries)} index entries")


if __name__ == "__main__":
    main()
