"""Reading the ingredient lines of the book."""

import re
from fractions import Fraction

from rules.ingredients import SEASONING
from rules.units import KITCHEN_UNITS, METRIC_UNITS, PIECE_UNITS

NUMBER = r"\d+\s+\d+/\d+|\d+/\d+|\d+(?:,\d+)?"
AMOUNT = re.compile(rf"^(?:ok\.\s*)?({NUMBER})(?:\s*(?:[—–]|--?)\s*({NUMBER}))?\s*")
KITCHEN_UNITS = [
    (re.compile(rf"^(?:(?:płask|kopiast|czubat)\w*\s+)?(?:{pattern})\b\.?\s*", re.IGNORECASE), unit)
    for pattern, unit in KITCHEN_UNITS
]

OPTIONAL = re.compile(
    r"\s*\((?:niekoniecznie|ewentualnie|do wyboru)\)|\s*,?\s*\b(?:niekoniecznie|ewentualnie)\b", re.IGNORECASE
)
NEXT_ITEM = (
    r"(?:\d|ok\.|kilka\b|(?:sól|pieprz|cukier|wanilia|waniła|cytryna|woda|wywar|mleko|ocet|czosnek|majeranek"
    r"|ziele|zielona|zielenina|papier|kwasek|musztarda|ogórek|pomidory|groszek|jajo|odpadki)\b)"
)
SEPARATOR = re.compile(rf"(?:;|,|\.)\s+(?={NEXT_ITEM})|;\s*|\s+i\s+(?=\d)")
GROUP_NAME = [
    re.compile(r"^(?!ok\b)([^:,()\d]{3,45})(?::|\.|\s·)\s*(?=\d)(.+)$"),
    re.compile(r"^([^:,]{2,45}?):\s*(.+)$"),
]
# Not counted in pieces like the ingredient before it: "1 cytryna lub kwasek cytrynowy".
UNCOUNTED = re.compile(r"(?:kwas|oc[eu]t|sok|skórk|wanili|olejek|esencj)", re.IGNORECASE)


def split_top_level(text, separator):
    """Like str.split, but leaves what is in parentheses alone."""
    parts, current, depth, i = [], "", 0, 0
    while i < len(text):
        if text[i] in "([":
            depth += 1
        elif text[i] in ")]":
            depth -= 1
        if depth == 0 and text.startswith(separator, i):
            parts.append(current)
            current = ""
            i += len(separator)
        else:
            current += text[i]
            i += 1
    return [*parts, current]


def split_line(line):
    """Split a line that holds several ingredients: "wody, odpadki rybne, 20 dkg włoszczyzny"."""
    parts, depth, start, i = [], 0, 0, 0
    while i < len(line):
        if line[i] in "([":
            depth += 1
        elif line[i] in ")]":
            depth -= 1
        m = SEPARATOR.match(line, i) if depth == 0 else None
        # a full stop only ends an ingredient that has an amount
        if m and (line[i] != "." or re.search(r"\d", line[start:i])):
            parts.append(line[start:i])
            start = i = m.end()
        else:
            i += 1
    parts.append(line[start:])
    return [p.strip() for p in parts if p.strip()]


def to_number(text):
    """Read a number like "2", "1,5", "1/2" or "1 1/2"."""
    return float(sum(Fraction(part) for part in text.replace(",", ".").split()))


def fix_amount(text):
    """Repair amounts misread by the OCR."""
    # "4 5 dkg" is 4—5, the dash is missing
    text = re.sub(
        r"^(\d+)\s+(\d+)(?=\s+\D)", lambda m: f"{m[1]}—{m[2]}" if int(m[2]) > int(m[1]) else m[0], text
    )
    # "3. dkg"
    text = re.sub(r"^(\d+)\.\s+(?=(?:dkg|kg|g|l)\b)", r"\1 ", text)
    # "1/8 i śmietanki", the l of litre read as another letter
    text = re.sub(
        rf"^((?:{NUMBER})/?\S*\s*(?:[—–-]\s*{NUMBER})?)\s+[iIJ|](?=\s)",
        lambda m: m[1] + " l" if "/" in m[1] else m[0],
        text,
    )
    # "1/4 mleka", the litre is missing
    return re.sub(
        r"^(\d+/\d+)\s+(?=(?:mleka|śmietan\w*|oleju|oliwy|wody|rosołu|wywaru|octu|wina|soku)\b)",
        r"\1 l ",
        text,
    )


def parse_amount(text):
    """Split "1/8—1/4 l śmietany" into (125.0, 250.0, "ml", "śmietany")."""
    text = fix_amount(text)
    m = AMOUNT.match(text)
    if not m:
        weight = re.search(rf"\((?:ok\.\s*)?({NUMBER})\s*(dkg|kg|g|l)\)", text)  # "szynka (ok. 5 kg)"
        if not weight:
            return None, None, None, text
        unit, factor = METRIC_UNITS[weight[2]]
        return round(to_number(weight[1]) * factor, 3), None, unit, text[: weight.start()].strip()

    low = to_number(m[1])
    high = to_number(m[2]) if m[2] else None
    rest = text[m.end() :]

    metric = re.match(r"^(dkg|akg|kg|g|l|ml)\b\.?\s*", rest)
    if metric:
        unit, factor = METRIC_UNITS[metric[1]]
        return round(low * factor, 3), high and round(high * factor, 3), unit, rest[metric.end() :]

    for pattern, unit in KITCHEN_UNITS:
        kitchen = pattern.match(rest)
        if kitchen:
            return low, high, unit, rest[kitchen.end() :]

    if re.match(r"^raz[ayu]?\b", rest):  # "2 razy tyle wody, ile wynosi objętość kaszy"
        of = re.search(r"objętość (\w+)", rest)
        return low, high, f"× objętość {of[1] if of else 'kaszy'}", rest

    return low, high, "szt", rest


def parse_item(line):
    """Read one ingredient: "nadzienie: 10 dkg masła lub margaryny".

    Returns the group, whether it is optional, and a list of alternatives as (low, high, unit, name).
    """
    text = line.strip()
    group = None
    m = GROUP_NAME[0].match(text) or GROUP_NAME[1].match(text)
    if m:
        group, text = m[1].strip(), m[2]

    in_parentheses = text.startswith("(") and text.endswith(")") and text.count("(") == 1
    optional = bool(OPTIONAL.search(text)) or in_parentheses
    text = OPTIONAL.sub("", text).strip()
    if optional and text.startswith("(") and text.endswith(")"):
        text = text[1:-1].strip()

    # "z mięsa, ryb lub jarzyn"
    text = re.sub(r"(\bz\s+[a-ząćęłńóśźż]+),\s+([a-ząćęłńóśźż]+)(?=\s+(?:lub|albo)\b)", r"\1 lub \2", text)

    alternatives = []
    for half in split_top_level(text, " lub "):
        for part in split_top_level(half, " albo "):
            if part.strip():
                first = alternatives[0] if alternatives else None
                alternatives.append(parse_alternative(part.strip(), first))
    return group, optional, alternatives


def parse_alternative(text, first):
    """Read one alternative. What it doesn't say is taken from the first one."""
    low, high, unit, name = parse_amount(text)
    name = re.sub(r"\s+bez\s+\w+$", "", name)  # "soku porzeczkowego bez cukru"
    if first:
        first_name = first[3]
        if re.fullmatch(r"[a-ząćęłńóśźż]+", name) and re.search(r"\bz\s+\w+$", first_name):
            name = re.sub(r"\w+$", name, first_name)  # "wywaru z jarzyn lub mięsa"
        elif re.fullmatch(r"[a-ząćęłńóśźż]+(?:ej|ego|ych)", name) and " " in first_name:
            name = first_name.rsplit(" ", 1)[0] + " " + name  # "wątroby cielęcej lub wieprzowej"
        if low is None and first[2] and not (first[2] in PIECE_UNITS and UNCOUNTED.match(name)):
            low, high, unit = first[:3]
    return low, high, unit, name.strip(" ,.;")


def vague_unit(line, ingredient):
    """The unit of an ingredient that has no amount: "kilka", "do smaku" or None."""
    if re.search(r"\bkilk[au]\b|\bparę\b", line, re.IGNORECASE):
        return "kilka"
    without_parentheses = re.sub(r"\([^)]*\)", "", line)
    if re.search(r"\d(?!\s*%)", without_parentheses):  # "ocet 3%" has no amount
        return None
    return "do smaku" if ingredient in SEASONING else None
