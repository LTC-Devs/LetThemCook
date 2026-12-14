# Database Overview

Let Them Cook uses **PostgreSQL 15**. Schema and migrations live in `backend/*/migrations/`, and the database container is configured in [compose.yaml](../compose.yaml) (full stack) or [backend/test-db/compose.yaml](../backend/test-db/compose.yaml) (local DB only).

Applying migrations automatically imports the cookbook dataset (`recipes/data/cookbook.json`):

```sh
cd backend
uv run --env-file .env python manage.py migrate
```

## Schema Diagram

![DB physical model](database.png)

Source: [database.mmd](database.mmd)

## Core Entities

- **Users & Preferences (`accounts`, `users`)**: Email-based `User` model, `UserSettings` (default servings, `metric`/`imperial` units, `blocked_ingredients`), and `UserFeaturePref` (`allergy`, `avoid`, `dislike`, `prefer`).
- **Cookbook (`recipes`)**: Hierarchical `Category` (with `meal_type`), `Recipe`, `RecipeItem` (quantities in ingredient base units `g`, `ml`, `pcs`, optional/alternative groups), `Ingredient`, and `IngredientFeature` (diets & allergens).
- **Pantry & Products (`products`, `pantry`)**: `Product` maps store items (or a generic ingredient fallback) to an `Ingredient`. `PantryItem` tracks individual stock batches with `expires_at` and status history (`available`, `consumed`, `discarded`) via `pghistory`.
- **Meal Planning & Shopping (`recommendations`, `shopping`)**: `PlannedMeal` tracks proposed/planned/completed/skipped meals with status history (`pghistory`), and `RecipeRating` stores user ratings. The shopping list has no separate table-missing items are calculated dynamically from planned meals minus available pantry stock.
