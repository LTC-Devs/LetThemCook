"""Recipes the book describes as another recipe with changes ("Przyrządzić według przepisu 529").

VARIANTS is keyed by recipe number. With an empty spec the recipe gets the ingredients and steps of the recipe it
refers to, followed by its own steps. Specs can change that with:

    base          [(recipe number, slice of its steps, ingredient filter)]; "own" marks where the own steps go
    drop          ingredients of the base recipe to leave out
    drop_groups   ingredient groups to leave out
    swap          [(old ingredient, new ingredient, [(pattern, replacement) for the ingredient line])]
    add           ingredient lines to add
    alternatives  [(ingredient, line to add as an alternative to it)]
    scale         factor for all the amounts, or {ingredient: factor}
    amounts       {ingredient: (amount, maximum, line)}
    step_edits    [(old text, new text)]
    note          steps to put first
    own           replaces the recipe's own steps
    own_first     put the recipe's own steps before the base's
    skip_first    leave out the first of the recipe's own steps
    first_own     replaces the first of the recipe's own steps
"""
"""Created with a help of GenAI due to the immense amount of recipes in the book"""


def without(*names):
    return lambda item, name: name not in names


def no_ingredients(item, name):
    return False


HORSE_DISHES = (855, 858, 859, 860, 861, 862, 863, 864, 865, 866, 867, 869, 856, 857, 868)
HORSE_WORDS = [
    (r"polędwicy wołowej", "polędwicy końskiej"),
    (r"polędwicy(?! końsk)", "polędwicy końskiej"),
    (r"wołowiny", "koniny"),
    (r"mięsa", "koniny"),
    (r"rostbefu", "rostbefu z koniny"),
]
BEEF_TO_HORSE = [(meat, "konina", HORSE_WORDS) for meat in ("wołowina", "polędwica wołowa", "mięso")]

VARIANTS = {
    50: dict(drop=["szynka"], step_edits=[("zawinąć w plastry szynki, ułożyć je", "ułożyć")], own=[]),
    88: dict(
        swap=[("cielęcina", "konina", [("cielęciny", "koniny")])],
        add=["boczek wędzony"],
        note=["Zamiast cielęciny użyć koniny, dodać boczku wędzonego."],
        own=[],
    ),
    94: dict(
        swap=[("nóżki", "nóżki", [("wieprzowych", "cielęcych")])],
        note=["Użyć nóżek cielęcych zamiast wieprzowych."],
        own=[],
    ),
    104: dict(
        base=[(75, slice(0, 0), None)],
        drop=["dorsz", "ryba"],
        drop_groups=["wywar"],
        add=["mięso z drobiu pozostałe z pieczenia lub gotowania"],
        skip_first=True,
    ),
    123: dict(
        swap=[("cielęcina", "drób", [("pieczonej cielęciny", "drobiu pieczonego lub gotowanego")])],
        note=["Zamiast mięsa dać drób pieczony lub gotowany."],
        own=[],
    ),
    124: dict(
        swap=[
            ("cielęcina", "zając", [("pieczonej cielęciny", "mięsa zająca pieczonego lub innej dziczyzny")])
        ],
        note=["Zamiast cielęciny dać mięso zająca pieczonego lub innej dziczyzny."],
        own=[],
    ),
    125: dict(
        swap=[("cielęcina", "ryba", [("pieczonej cielęciny", "ryby gotowanej")])],
        note=["Zamiast mięsa dać rybę gotowaną."],
        own=[],
    ),
    190: dict(
        swap=[("mięso", "ryba", [("mięsa z kością", "mięsa i odpadków jadalnych ryb")])],
        drop=["kości"],
        note=["Zamiast z mięsa z kośćmi ugotować wywar z mięsa i odpadków jadalnych ryb."],
        own=[],
    ),
    302: dict(
        add=["1—2 łyżeczki ugotowanych siekanych grzybów"],
        note=["Do ciasta dodać 1—2 łyżeczki ugotowanych siekanych grzybów."],
        own=[],
    ),
    312: dict(
        swap=[("mięso", "drób", [("mięsa pieczonego", "mięsa z drobiu pieczonego")])],
        note=["Użyć mięsa z drobiu."],
        own=[],
    ),
    313: dict(
        swap=[
            ("mięso", "ryba", [("mięsa pieczonego lub gotowanego", "ryby pieczonej, gotowanej lub smażonej")])
        ],
        own_first=True,
    ),
    325: dict(scale=0.5, own=["Gdy ostygnie, pokrajać w paski."]),
    430: dict(
        swap=[
            ("kasza jęczmienna", "kasza gryczana", [("kaszy perłowej", "kaszy gryczanej lub krakowskiej")])
        ],
        amounts={"woda": (1.5, None, "1 1/2 raza tyle wody, ile wynosi objętość kaszy")},
        note=[
            "Zamiast kaszy jęczmiennej lub ryżu użyć kaszy gryczanej lub krakowskiej (dać 1 1/2 raza tyle wody, ile wynosi objętość kaszy)."
        ],
        own=[],
    ),
    431: dict(
        swap=[("kasza gryczana", "kasza kukurydziana", [("kaszy gryczanej palonej", "kaszy kukurydzianej")])],
        alternatives=[("twaróg", "40 dkg bryndzy")],
        note=["Zamiast kaszy gryczanej użyć kaszy kukurydzianej; zamiast sera można dać bryndzę."],
        own=[],
    ),
    441: dict(add=["1 surowe żółtko", "20 dkg szpinaku", "3—5 dkg koncentratu pomidorowego"]),
    475: dict(add=["mąka", "śmietana"]),
    523: dict(
        swap=[("bakłażany", "kabaczki", [("bakłażanów", "młodych kabaczków lub ogórków")])],
        note=["Zamiast bakłażanów użyć młodych kabaczków lub ogórków."],
        own=[],
    ),
    530: dict(
        swap=[("groch", "fasola", [("grochu", "fasoli")])],
        own=[],
        step_edits=[
            ("Groch przebrać", "Fasolę przebrać"),
            ("Gdy groch jest miękki", "Gdy fasola jest miękka"),
            ("Groch podgrzać", "Fasolę podgrzać"),
        ],
    ),
    532: dict(
        swap=[("groch", "soczewica", [("grochu", "soczewicy")])],
        own=[],
        step_edits=[
            ("Groch przebrać", "Soczewicę przebrać"),
            ("Gdy groch jest miękki", "Gdy soczewica jest miękka"),
            ("Groch podgrzać", "Soczewicę podgrzać"),
        ],
    ),
    534: dict(
        swap=[("fasola", "groch", [("fasoli", "grochu")])],
        own=[],
        step_edits=[
            ("Fasolę przebrać", "Groch przebrać"),
            ("Gdy jest miękka", "Gdy jest miękki"),
            ("Do zimnej fasoli", "Do zimnego grochu"),
        ],
    ),
    649: dict(add=["1/8 l wina", "1/8 l wody", "1/8 l śmietany"]),
    666: dict(
        swap=[("szynka", "cielęcina", [("szynka wieprzowa", "szynka cielęca")])],
        note=["Zamiast szynki wieprzowej użyć szynki cielęcej."],
        own=[],
    ),
    712: dict(
        swap=[
            ("wołowina", "cielęcina", [("wołowiny", "cielęciny")]),
            ("wieprzowina", "cielęcina", [("wieprzowiny", "cielęciny")]),
        ],
        note=["Zamiast wołowiny i wieprzowiny użyć cielęciny."],
        own=[],
    ),
    728: dict(
        swap=[("ozór", "ozór", [("ozorków", "ozorków wieprzowych")])],
        note=["Użyć ozorków wieprzowych."],
        own=[],
    ),
    729: dict(
        swap=[("ozór", "ozór", [("ozorków", "ozorków wieprzowych")])],
        note=["Użyć ozorków wieprzowych."],
        own=[],
    ),
    749: dict(alternatives=[("szynka", "30 dkg kiełbasy")], own=[]),
    750: dict(
        swap=[("nóżki", "nóżki", [("cielęce", "wieprzowe")])], note=["Użyć nóżek wieprzowych."], own=[]
    ),
    751: dict(
        base=[
            (668, None, None),
            "own",
            (696, slice(1, 6), lambda item, name: item["group"] == "ciasto" or name == "tłuszcz"),
        ],
        swap=[("ozór", "ozór", [("ozorków", "ozorków wieprzowych")])],
        own=["Ugotowane ozorki pokrajać w skośne, grube plastry."],
    ),
    753: dict(
        swap=[
            (m, "podroby", [(r".*", "30—40 dkg podrobów")])
            for m in ("wieprzowina", "baranina", "cielęcina", "wołowina")
        ],
        note=["Zamiast mięsa użyć podrobów."],
        own=[],
    ),
    764: dict(
        base=[(726, None, without("szynka")), "own", (762, None, None)],
        own=["Zapeklowane mięso opłukać w dużej ilości wody, osączyć."],
    ),
    771: dict(
        swap=[
            (
                "wołowina",
                "wieprzowina",
                [(r"wołowiny z kością \(skrzydło, łopatka\)", "wieprzowiny z kością (łopatka)")],
            )
        ],
        note=["Zamiast wołowiny użyć wieprzowiny."],
        own=[],
    ),
    783: dict(
        swap=[("cielęcina", "baranina", [("mostka cielęcego", "mostka baraniego")])],
        note=["Zamiast mostka cielęcego użyć mostka baraniego."],
    ),
    818: dict(
        swap=[("mózg", "mózg", [("móżdżku cielęcego", "mózgu wołowego")])],
        note=["Zamiast móżdżku cielęcego użyć mózgu wołowego."],
        own=[],
    ),
    853: dict(swap=[("ozór", "ozór", [("1 ozór", "1 ozór koński")])], note=["Użyć ozora końskiego."], own=[]),
    **{n: dict(swap=BEEF_TO_HORSE, note=["Zamiast wołowiny użyć koniny."], own=[]) for n in HORSE_DISHES},
    870: dict(
        base=[(801, slice(0, 3), None)],
        drop_groups=["szary sos"],
        swap=[("ozór", "ozór", [("ozór wołowy", "ozór koński")])],
        add=["sos beszamelowy lub sos chrzanowy", "masło", "bułka tarta"],
        skip_first=True,
    ),
    871: dict(
        base=[(801, slice(0, 3), None)],
        drop_groups=["szary sos"],
        swap=[("ozór", "ozór", [("ozór wołowy", "ozór koński")])],
        add=["sos pomidorowy"],
        skip_first=True,
    ),
    881: dict(
        swap=[("baranina", "wieprzowina", [(r"baraniny z kością \(mostek, górka\)", "żeberek wieprzowych")])],
        note=["Zamiast baraniny użyć żeberek wieprzowych."],
        own=[],
    ),
    922: dict(scale={"mięso": 0.5, "ryba": 0.5}, add=["50 dkg kapusty cukrowej"], own_first=True),
    923: dict(
        base=[(920, slice(0, 2), without("smalec"))],
        first_own="Formować paszteciki z nadzieniem z mięsa, szynki lub parówek, albo z mięsa i kapusty cukrowej.",
    ),
    927: dict(base=[(920, slice(0, 2), without("smalec"))], skip_first=True),
    928: dict(scale={"mięso": 0.5, "ryba": 0.5}, add=["50 dkg kapusty cukrowej"], own_first=True),
    934: dict(
        swap=[("nerki", "drób", [("nerek cielęcych", "resztek pieczonego drobiu lub uduszonych podróbek")])],
        note=[
            "Zamiast nerek dać resztki pieczonego drobiu, jak mięso obrane z grzbietu, skrzydełek, nóżek lub uduszone podróbki z gęsi, indyka, kaczki itp., można również użyć resztki innego mięsa pieczonego lub duszonego."
        ],
        own=[],
    ),
    978: dict(
        swap=[("szynka", "dziczyzna", [("szynka wieprzowa", "szynka z dzika")])],
        note=["Zamiast szynki wieprzowej użyć szynki z dzika."],
        own=[],
    ),
    986: dict(
        swap=[
            (m, "zając", [(r".*", "przodek zająca z podrobami i łopatkami")]) for m in ("podroby", "mięso")
        ],
        note=["Zamiast królika użyć zająca."],
        own=[],
    ),
    991: dict(
        swap=[
            (
                "wołowina",
                "dziczyzna",
                [
                    (
                        r"wołowiny bez kości \(zrazowa, krzyżowa, łopatka\)",
                        "mięsa z jelenia (z łopatki lub z udźca)",
                    )
                ],
            )
        ],
        own=[
            "Przyrządza się z mięsa jelenia z łopatki lub z udźca.",
            "Potrawy z dziczyzny duszone można przyrządzać w szybkowarze.",
        ],
        own_first=True,
    ),
    1002: dict(
        swap=[("zając", "królik", [("comber i uda zajęcze", "comber i uda królika")])],
        note=["Zamiast zająca użyć królika."],
        own=[],
    ),
    1021: dict(
        add=["30 dkg pomidorów lub 5 dkg koncentratu pomidorowego"],
        own=[
            "Dodać ugotowane i przetarte pomidory (30 dkg świeżych pomidorów) lub koncentrat pomidorowy (5 dkg)."
        ],
    ),
    1058: dict(
        swap=[("dynia", "rokitnik", [("obranej dyni", "owoców rokitnika")])],
        note=["Zamiast dyni dać zmiażdżone owoce rokitnika."],
        own=[],
    ),
    1109: dict(
        add=["parę łyżek mocnego karmelu"],
        own=[
            "Do masy z żółtek dodać parę łyżek mocnego karmelu (przepis 1368).",
            "Smaczny jest z dodatkiem zrumienionych orzechów lub migdałów.",
        ],
    ),
    1112: dict(add=["mocny napar z herbaty"], note=["Żółtka zaparzyć mocnym naparem z herbaty."], own=[]),
    1159: dict(
        add=["2 dkg kakao lub 5 dkg czekolady"],
        note=[
            "Dodać 2 dkg kakao, które należy najpierw zagotować z mlekiem.",
            "Zamiast kakao można dodać 5 dkg czekolady.",
        ],
        own=[],
    ),
    1163: dict(
        swap=[("wanilia", "kawa", [(r".*", "2 dkg palonej, zmielonej kawy")])],
        alternatives=[("kawa", "1 łyżka ekstraktu kawy naturalnej „Marago”")],
        note=[
            "Zamiast wanilii dodać 2 dkg palonej, zmielonej i zaparzonej kawy lub 1 łyżkę ekstraktu kawy naturalnej „Marago”; napar musi być mocny.",
            "Dodawać napar do sosu w czasie ubijania na parze.",
        ],
        own=[],
    ),
    1196: dict(
        base=[
            (
                1194,
                slice(0, 2),
                lambda item, name: name != "marmolada" and "posypania" not in item["original"],
            )
        ]
    ),
    1229: dict(base=[(1228, slice(0, 9), without("marmolada"))]),
    1230: dict(base=[(1228, slice(0, 9), None)]),
    1231: dict(base=[(1228, slice(0, 9), without("marmolada"))], add=["migdały"]),
    1232: dict(base=[(1228, slice(0, 9), without("marmolada"))]),
    1274: dict(
        base=[
            (
                1273,
                slice(0, 6),
                without("czereśnie", "wiśnie", "śliwki", "jabłka", "cukier puder"),
            )
        ],
        first_own="Przyrządzić masę serową (przepis 1357).",
    ),
    1288: dict(
        base=[(1287, slice(0, 10), None)],
        drop_groups=["nadzienie"],
        own=["Upieczone, ostudzone ptysie przekrajać, przełożyć masą z piany (przepis 1353)."],
    ),
    1300: dict(
        drop_groups=["masa pomarańczowa"],
        note=["Zamiast masy pomarańczowej dać masę jabłkową (przepis 1350)."],
        own=[],
    ),
    1376: dict(add=["rum lub likier maraschino"], own=["Przyprawić do smaku rumem lub likierem maraschino."]),
    1101: dict(
        swap=[
            (m, "jabłka", [(r".*", "obierzyny i gniazda nasienne z jabłek")]) for m in ("maliny", "porzeczki")
        ],
        add=["sok z cytryny lub kwasek cytrynowy"],
        own_first=True,
    ),
    1491: dict(
        base=[(1490, slice(3, 6), no_ingredients)],
        step_edits=[("Jabłka można", "Gruszki można")],
        add=["gruszki"],
        own_first=True,
    ),
    **{n: {} for n in (77, 78, 79, 80, 82, 323, 324, 682, 821, 849, 854, 883, 1374)},
}
