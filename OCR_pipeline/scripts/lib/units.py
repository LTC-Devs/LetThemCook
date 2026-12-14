"""Converting amounts to the base unit of each ingredient (g, ml or szt)."""

from collections import Counter, defaultdict
from fractions import Fraction

from rules.units import BASE_UNITS, CONVERSIONS, PIECE_UNITS, PLURALS, VOLUME


def unit_kind(unit):
    if unit in VOLUME:
        return "ml"
    if unit in PIECE_UNITS:
        return "szt"
    return "g" if unit == "g" else None


def choose_base_units(items, names):
    """Ingredient id -> base unit: the one most of its amounts are in."""
    counts = defaultdict(Counter)
    for item in items:
        kind = unit_kind(item["unit"])
        if item["amount"] is not None and kind:
            counts[item["ingredient_id"]][kind] += 1

    def most_common(ingredient):
        return max(("g", "ml", "szt"), key=lambda unit: counts[ingredient][unit])

    return {i: BASE_UNITS.get(name) or most_common(i) for i, name in names.items()}


def conversion(name, unit, base):
    """How many base units are in one unit of the ingredient, None if unknown."""
    if unit == base:
        return 1
    if (name, unit) in CONVERSIONS:
        return CONVERSIONS[name, unit]
    if base == "szt" and unit in PIECE_UNITS:
        return 1
    density = CONVERSIONS.get((name, "ml"))
    if unit in VOLUME:
        if base == "ml":
            return VOLUME[unit]
        if base == "g" and density:
            return VOLUME[unit] * density
    if unit == "g" and base == "ml" and density:
        return 1 / density
    return None


def decimal(x):
    return f"{x:g}".replace(".", ",")


def fraction(x):
    """Write 1.5 as "1 1/2", for anything down to eighths."""
    f = Fraction(x).limit_denominator(8)
    if abs(float(f) - x) > 1e-6 * max(1, x):
        return decimal(x)
    whole, rest = divmod(f.numerator, f.denominator)
    parts = []
    if whole:
        parts.append(str(whole))
    if rest:
        parts.append(f"{rest}/{f.denominator}")
    return " ".join(parts) or "0"


def plural(n, unit):
    if unit == "szt":
        return "szt."
    if unit not in PLURALS:
        return unit
    one, few, many, part = PLURALS[unit]
    if n != int(n):
        return part
    if n == 1:
        return one
    return few if n % 10 in (2, 3, 4) and n % 100 not in (12, 13, 14) else many


def describe(low, high, unit):
    """Write (2, 3, "łyżka") as "2–3 łyżki"."""
    number = decimal if unit in ("g", "ml") else fraction
    amount = f"{number(low)}–{number(high)}" if high else number(low)
    return f"{amount} {plural(high or low, unit)}"


def convert(item, name, base):
    """Amount, maximum amount and quantity note of an item in the ingredient's base unit.

    The note keeps the amount as the book gives it, if that isn't in the base unit.
    """
    low, high, unit = item["amount"], item["amount_max"], item["unit"]
    if low is None:
        return None, None, unit
    note = None if unit == base else describe(low, high, unit)
    factor = conversion(name, unit, base)
    if factor is None:
        return None, None, note
    return round(low * factor, 3), high and round(high * factor, 3), note
