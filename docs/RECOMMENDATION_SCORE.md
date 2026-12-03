# Ranking przepisów (0–100 punktów)

Endpoint: `GET /api/recommendations/?count=3` (zalogowany użytkownik, autoryzacja tokenem).
Dane: publiczne przepisy z książki, `RecipeItem` (ilości) i aktywne partie `PantryItem`.
Wynik przeliczany jest przy każdym żądaniu; zmiana spiżarni zmienia ranking.

## Wzór

Dla każdego obowiązkowego składnika `i` o **znanej ilości** `q_i`:

- `s_i` — suma nieprzeterminowanych(!) zapasów tego składnika w jego jednostce bazowej;
- `u_i` — część tych zapasów z terminem ważności w ciągu kolejnych 48 godzin;
- `n` — liczba ocenianych składników.

Punktacja:

1. **Dostępność (0–60):** `60 * sum(min(s_i/q_i, 1)) / n`
2. **Kompletne składniki (0–25):** `25 * liczba(s_i >= q_i) / n`
3. **Szybkie zużycie (0–15):** `15 * sum(min(s_i, u_i, q_i)/q_i) / n`

`base_score = zaokrąglenie(sumy, 1 miejsce)`.
Jeżeli użytkownik wybrał etykiety składników w profilu, dla każdego **unikalnego**
dopasowanego tagu z ustawieniem `prefer` doliczamy 5 punktów, a dla `dislike`
odejmujemy 5 punktów. Wynik końcowy jest ograniczony do przedziału 0–100.
`score_breakdown.preferences` pokazuje faktycznie zastosowaną korektę.
Sortowanie malejąco wg `score`.
Przy remisie najpierw mniej braków, potem mniejsze ID przepisu.

**Przykład (23 listopada):** przepis wymaga 500 g bakłażanów.
- Nie mam bakłażanów: `0/100`.
- Mam 250 g: `30/100` (połowa wymaganej ilości, ale składnik nadal niekompletny).
- Mam 500 g, świeże: `85/100`.
- Mam 500 g z ważnością w ciągu 48 godzin: `100/100`.

## Zasady dodatkowe

- Jednostki pochodzą z katalogu składników: `g`, `ml`, `pcs`. Nie mieszamy gramów z mililitrami.
- Partie po terminie ważności lub wycofane ze spiżarni nie są liczone.
- Składniki opcjonalne są pomijane. Dla grupy zamienników wybieramy najlepiej dostępny wariant, nie wymagamy wszystkich.
- Składniki o nieznanych ilościach (`do smaku`) **nie są oceniane ilościowo**. W API widać liczbę takich pozycji; to ograniczenie danych z OCR.
- Przepis bez ani jednej mierzalnej, obowiązkowej ilości nie bierze udziału w rankingu. (sadge)
- To heurystyka punktowa, nie model uczenia maszynowego
- W stanie pustej spiżarni podstawowy wynik wynosi 0 punktów; tag `prefer` może podwyższyć wynik końcowy.
