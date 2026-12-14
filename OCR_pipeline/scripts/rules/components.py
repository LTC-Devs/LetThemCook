"""Which parts of a recipe to copy into the recipes that refer to it.

For example "przyrządzić sos majonezowy (przepis 1040)" gets the steps and ingredients of recipe 1040.
"""
"""Created with a help of GenAI due to the immense amount of recipes in the book"""
import re
from typing import NamedTuple


class Part(NamedTuple):
    kind: str  # "component", "method" or "text"
    steps: list | None = None  # indexes of the steps to copy, None for all of them
    items: dict | None = None  # ingredient filter, see select_items in step 012


def part(steps, **items):
    """Some of the steps and the ingredients that go with them."""
    return Part("component", list(steps), items or None)


def steps_only(steps):
    """Steps without ingredients, for when the referring recipe lists its own."""
    return Part("method", list(steps))


WHOLE = Part("component")
METHOD = Part("method")
KEEP_TEXT = Part("text")

# Recipes in these categories only exist to be used in others, so they are copied whole.
ALWAYS_WHOLE = re.compile(r"^(Sosy|Wywary i zasmażki|Lukry i syropy|Masy|Nadzienia|Dodatki do zup)")

# fmt: off
WHOLE_RECIPES = (
    27, 36, 85, 91, 92, 113, 126, 127, 181, 276, 333, 342, 358, 365, 367, 368, 369, 380, 381, 385,
    386, 450, 455, 464, 478, 486, 669, 693, 716, 735, 825, 835, 950, 1098, 1224,
)
KEEP_TEXT_RECIPES = (
    45, 52, 75, 103, 247, 373, 665, 781, 1506, 1510,
)
# fmt: on

# Keyed by the number of the recipe referred to. A list holds (pattern, part) pairs: the first pattern found in
# the referring sentence decides.
COMPONENTS = {
    **dict.fromkeys(WHOLE_RECIPES, WHOLE),
    **dict.fromkeys(KEEP_TEXT_RECIPES, KEEP_TEXT),
    61: part([1, 2, 3], groups=["zaprawa z octu"]),
    66: part(range(5, 20)),
    134: [(r"ogórki", part([2], canon_in=["ogórki"])), (r".", KEEP_TEXT)],
    136: part([0], canon_in=["pomidory"]),
    139: part([0], canon_in=["bułka", "masło"]),
    144: part([0], canon_in=["bułka"]),
    148: [
        (r"ciast", part([1, 2, 3], groups=["ciasto kruche"])),
        (r"nadzien", part([9, 10, 11, 12], groups=["nadzienie"])),
    ],
    151: [(r"ciast", part([0, 1, 2], groups=["ciasto"]))],
    188: [
        (r"barszcz", WHOLE),
        (r"wywar", part([0, 1], canon_not=["buraki", "kwas burakowy", "czosnek", "cukier"])),
    ],
    223: part([0], canon_not=["mąka pszenna", "kwas burakowy", "czosnek", "cukier", "śmietana"]),
    282: [(r"podprawi", steps_only([2]))],
    370: [
        (r"ciast", part([1, 2], groups=["ciasto"])),
        (r"nadzien", part([0], groups=["nadzienie"])),
        (r"ugotowa", steps_only([5, 6, 7, 8])),
    ],
    375: [(r"[Nn]adzien", steps_only([0]))],
    376: part([0, 1, 2, 3], canon_not=["słonina", "cebula"]),
    377: part([0, 1], canon_not=["masło", "margaryna", "bułka tarta", "słonina"]),
    378: part([0], groups=["ciasto"]),
    397: part([1, 2], canon_not=["topinambur", "natka pietruszki"]),
    400: [
        (r"nadzien", part(range(8, 12), groups=["nadzienie"])),
        (r"ciast", part(range(8), groups=["ciasto"])),
    ],
    408: [(r"\bparze\b", steps_only([3, 4, 5])), (r".", steps_only(range(8)))],
    409: steps_only([0]),
    412: steps_only([0, 1]),
    413: steps_only([0, 1, 2]),
    414: part([0, 1], none=True),
    415: steps_only([5, 6, 7, 8]),
    461: part([4, 5, 6], groups=["grzanki"]),
    500: part([0, 1]),
    513: steps_only([1, 2, 3, 4]),
    603: part([0, 1], groups=["wywar"]),
    613: part([3, 4, 5, 6], groups=["masa rybna"]),
    619: steps_only([0, 1]),
    630: part([1, 2, 3, 4], canon_not=["bułka tarta", "natka pietruszki", "tłuszcz"]),
    631: part([2, 3, 4, 5], groups=["ciasto"]),
    664: steps_only([0, 1, 2]),
    668: part([0, 1, 2, 3, 4]),
    689: [(r"[Mm]as", part([0, 1, 2], canon_not=["bułka tarta", "tłuszcz", "masło"])), (r".", WHOLE)],
    694: part([0, 1, 2, 3], canon_in=["cielęcina", "warzywa", "sól"]),
    696: part([1, 2], groups=["ciasto"]),
    697: part(
        [0, 1, 2, 3, 4], groups_not=["panierunek"], canon_not=["tłuszcz", "cytryna", "natka pietruszki"]
    ),
    711: steps_only([0]),
    726: part(range(1, 10), groups=["załewa"]),
    727: steps_only([1, 2, 3, 4]),
    779: part([3, 4], groups=["ryż"]),
    793: part(
        [1],
        canon_in=[
            "cebula",
            "marchew",
            "pietruszka",
            "seler",
            "liść laurowy",
            "ziele angielskie",
            "olej",
            "pieprz",
            "jałowiec",
            "warzywa",
            "cukier",
            "ocet",
        ],
    ),
    795: part([0, 1, 2, 3, 4, 5], groups=["zaprawa z warzyw"], canon_in=["czosnek"]),
    798: part(range(6)),
    800: part(range(1, 8), groups=["za/ewa"]),
    801: [(r"karmel", steps_only([3])), (r".", part([0, 1, 2, 8], groups_not=["szary sos"]))],
    809: steps_only([0, 1]),
    812: [(r"[Mm]ięso", steps_only([0, 1])), (r"grzank", steps_only([2])), (r"filet", steps_only([4, 5]))],
    832: [(r"dalej", steps_only(range(5, 12)))],
    834: part([0], groups=["zaprawa z warzyw"]),
    843: steps_only([0]),
    913: part([0, 1, 2, 3], groups=["nadzienie"]),
    915: steps_only([5, 6, 7]),
    961: [(r"[Nn]astępnie", steps_only(range(6, 12))), (r".", steps_only([0, 1]))],
    966: [(r"[Dd]alej", steps_only(range(12, 18))), (r".", steps_only(range(5)))],
    970: steps_only([1, 2, 3, 4]),
    971: part([0, 1, 2, 3, 9, 10], groups=[None]),
    982: part([1, 2, 3], groups=["zaprawa z warzyw"]),
    987: part([0], groups=["bajc"]),
    1122: part([0, 1], canon_in=["mak"]),
    1123: steps_only([6, 7, 8, 9]),
    1125: [
        (r"[Dd]alej", steps_only([7, 8, 9, 10])),
        (r".", part([1, 2], canon_in=["mąka pszenna", "jajo", "sól", "woda"])),
    ],
    1132: part([0], groups=["ciasto"]),
    1141: part([0], canon_not=["jabłka", "dynia", "cynamon", "śmietana", "śmietanka", "cukier puder"]),
    1173: part([0, 1, 2, 3, 4], groups=["ciasto"]),
    1174: part([0, 1, 2], groups=[None]),
    1181: [
        (r"[Uu]piec", part([0, 1, 2, 3, 4, 5, 9, 10], groups=["ciasto"])),
        (r".", part(range(6), groups=["ciasto"])),
    ],
    1182: steps_only([1, 2, 3, 4]),
    1184: steps_only([4, 5]),
    1185: part([0], canon_in=["mąka pszenna", "masło", "margaryna", "żółtko", "cukier puder", "jajo"]),
    1187: part([0, 1, 3], canon_in=["śliwki", "morele"]),
    1194: [
        (r"[Dd]alej", steps_only(range(2, 12))),
        (r".", part([0, 1], orig_not=["posypania"], canon_not=["marmolada"])),
    ],
    1200: part([0, 1], orig_not=["posypania"], canon_not=["białko jaja"]),
    1210: part([0, 1]),
    1217: [(r"[Dd]alej", steps_only([4, 5])), (r".", part([0, 1, 2, 3]))],
    1223: part([1, 2], groups=["masa serowa"]),
    1234: [
        (r"[Uu]piec", part(range(8), groups=["ciasto maślane", "ciasto podstawowe (kluskowe)"])),
        (r".", part(range(6), groups=["ciasto maślane", "ciasto podstawowe (kluskowe)"])),
    ],
    1237: part([0, 1, 2], canon_not=["marmolada"], orig_not=["posmarowania", "posypania"]),
    1239: part([0, 1], canon_not=["jabłka"]),
    1242: part(range(5), canon_not=["marmolada", "orzechy włoskie"]),
    1261: [(r"ciast", part(range(6), orig_not=["smarowania"]))],
    1262: [(r"ciast", part(range(1, 9), orig_not=["smarowania", "formy"]))],
    1267: [(r"rożki", steps_only([3, 4, 5, 6]))],
    1273: [(r"ciast", part(range(6), canon_not=["czereśnie", "wiśnie", "śliwki", "jabłka", "cukier puder"]))],
    1278: [(r"ciast", part(range(1, 13), groups=["ciasto"]))],
    1280: [(r"ciast", part([1, 2], groups=["ciasto"]))],
    1281: steps_only(range(21)),
    1284: [
        (
            r"ciast",
            part(
                [0, 1, 2, 3],
                canon_not=["cukier waniliowy"],
                groups_not=["lukier pomadkowy rumowy lub maraschino"],
            ),
        )
    ],
    1287: part(range(10), groups=["ciasto"]),
    1294: steps_only([4, 5, 6]),
    1298: [(r"ciast", part(range(10), groups=["kruche ciasto", "wanilia"]))],
    1461: [(r"[Dd]alej", steps_only(range(1, 11))), (r"pasteryzowa", steps_only(range(4, 10)))],
    1471: [(r"uszczelnia", steps_only([5, 6, 7, 8])), (r".", KEEP_TEXT)],
    1482: [(r"[Dd]alej", steps_only(range(3, 11)))],
    1527: [(r"[Dd]alej", steps_only(range(3, 13)))],
}

# Sauces that some recipes list as an ingredient but never explain how to make:
# (recipe number, pattern for the step that uses the sauce).
SAUCES = {
    "sos beszamelowy": (1012, r"be[sz]+[sz]?a?mel"),
    "sos waniliowy": (1158, r"waniliow"),
    "sos koperkowy": (1028, r"koperkow"),
    "sos pomidorowy": (1019, r"pomidorow"),
    "sos grzybowy": (1017, r"grzybow"),
    "sos chrzanowy": (1014, r"chrzanow"),
}

# (referring recipe, recipe referred to): how much of it is needed.
SCALE = {(134, 126): 1 / 3, (1264, 1358): 1 / 2}

# The ingredient a recipe produces, where its title doesn't say.
PRODUCES = {113: "sałatka jarzynowa", 126: "sałatka z raków", 127: "sałatka śledziowa"}

# Ingredients that are dropped when the recipe that produces them is copied in.
REPLACEABLE = re.compile(
    r"^(?:sos\b|sałatka|majonez$|galareta mięsna$|rosół$|wywar|sałatka jarzynowa$|makaron$|kluski kładzione$|"
    r"ciasto naleśnikowe$|masa makowa$|masa serowa$|lukier$|kaimak$|karmel$|pasztet$)"
)
