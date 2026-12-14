# Ingredient Blocking & Dietary Preferences

Users can exclude specific ingredients and dietary/allergy tags from their dinner recommendations in `/profile`.

## How It Works

- **Blocked ingredients (`GET/PUT /api/profile/`)**: Stores canonical ingredient IDs (`blocked_ingredient_ids`) alongside `household_size` and `measurement_system` (`metric` / `imperial`).
- **Dietary & allergy tags (`GET /api/profile/features/`, `GET/POST /api/profile/feature-prefs/`, `DELETE /api/profile/feature-prefs/<id>/`)**: Users can assign preference levels to ingredient features (e.g. `meat`, `milk`, `gluten`):
  - `allergy` and `avoid` — **strictly exclude** any recipe containing a matching ingredient before scoring (including optional, alternative, or unquantified items).
  - `dislike` and `prefer` — **adjust the score** by `-5` or `+5` points per unique matched tag without hiding the recipe.

## Scope & Limitations

- Filtering applies to dinner recommendations (`GET /api/recommendations/`), not to general cookbook browsing (`/api/recipes/`).
- Updating preferences affects future recommendations only and does not remove already saved planned meals.
- Feature tags come from the imported cookbook data; untagged ingredients are not matched automatically, so this should not be treated as a medical allergy safety check.
