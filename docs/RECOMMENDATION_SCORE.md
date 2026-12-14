# Recipe Recommendation Score (0–100)

`GET /api/recommendations/` ranks public **dinner** recipes (`meal_type=dinner`) live from your current pantry stock. It is a deterministic, explainable heuristic (no ML) that updates immediately as your pantry changes.

## Scoring Breakdown

For every required ingredient `i` with a known quantity `q_i` (using the upper bound if a range is given):

- `s_i` — total non-expired, `available` pantry stock for that ingredient (in its base unit: `g`, `ml`, or `pcs`)
- `u_i` — portion of `s_i` expiring within the next 48 hours
- `n` — number of scored ingredients in the recipe

Points are awarded across three components:

1. **Availability (0–60)**: `60 * sum(min(s_i / q_i, 1)) / n` — how much of the required ingredients you already have.
2. **Complete ingredients (0–25)**: `25 * count(s_i >= q_i) / n` — bonus for having the full required amount of an ingredient.
3. **Expiring soon (0–15)**: `15 * sum(min(s_i, u_i, q_i) / q_i) / n` — priority for using stock expiring within 48 hours.

If the user has `prefer` or `dislike` ingredient tags, each unique matched tag adds `+5` or `-5` points, and the final score is clamped to `0–100`. Recipes are sorted by highest score, then fewest missing ingredients, then lowest recipe ID.

### Example

A recipe needs `500 g` of eggplant:
- `0 g` in pantry → `0/100`
- `250 g` in pantry → `30/100` (50% coverage, ingredient still incomplete)
- `500 g` fresh → `85/100`
- `500 g` expiring within 48h → `100/100`

## Additional Rules

- Expired or consumed/discarded pantry batches are ignored.
- Optional ingredients are skipped; for alternative groups, only the best-covered option is counted.
- Unquantified ingredients (e.g. "to taste") are not scored quantitatively; recipes with no measurable required ingredients are excluded from ranking.
