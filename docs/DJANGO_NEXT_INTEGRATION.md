# Django ↔ Next.js Integration

Next.js connects to the Django REST API on the **server side** via `fetchDjango` ([frontend/src/lib/django.ts](../frontend/src/lib/django.ts)) using token authentication (`Authorization: Token ...` stored in cookies), so no browser CORS configuration is needed.

## Configuration

- `DJANGO_API_URL` (or `NEXT_PUBLIC_API_URL`) — base URL of the Django server (defaults to `http://backend:8000` inside Docker; set to `http://127.0.0.1:8000` in `frontend/.env.local` for local `npm run dev`).

## Main API Endpoints

All application endpoints require an authenticated user (except `/api/auth/register/`, `/api/auth/login/`, and `/healthz`).

- `POST /api/auth/register/`, `POST /api/auth/login/`, `POST /api/auth/logout/` — authentication
- `GET /api/recipes/`, `GET /api/recipes/suggestions/`, `GET /api/recipes/<id>/` — public cookbook recipes (search, `meal_type`, `letter`, pagination)
- `GET/POST /api/pantry/`, `PATCH/DELETE /api/pantry/<id>/`, `GET /api/pantry/ingredients/` — pantry batches
- `GET /api/products/lookup/?ean=...` — barcode lookup (Open Food Facts + local catalog)
- `GET /api/recommendations/` — ranked dinner recommendations (`count`, `include`, `exclude`)
- `GET/POST /api/planned-meals/`, `PATCH/DELETE /api/planned-meals/<id>/` — meal plan CRUD
- `GET /api/shopping/`, `POST /api/shopping/plan/`, `POST /api/shopping/purchase/` — computed shopping list
- `GET/PUT /api/profile/`, `GET /api/profile/features/`, `GET/POST /api/profile/feature-prefs/`, `DELETE /api/profile/feature-prefs/<id>/` — user settings & dietary preferences
