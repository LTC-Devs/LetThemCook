# LetThemCook Backend

Django + DRF backend for LetThemCook. Requires **Python 3.12+**.

## Quick Start

1. **Install dependencies** (in `backend/`):
   ```sh
   uv sync
   ```
   *(Or with pip: `python -m venv .venv && pip install .`)*

2. **Configure environment variables**:
   ```sh
   cp template.env .env
   ```

3. **Start PostgreSQL**:
   ```sh
   docker compose -f test-db/compose.yaml --env-file .env up -d
   ```

4. **Apply migrations and run the server**:
   ```sh
   uv run --env-file .env python manage.py migrate
   uv run --env-file .env python manage.py runserver
   ```

## Useful URLs (local)
- **API Docs (Swagger UI):** http://127.0.0.1:8000/api/schema/swagger-ui/
- **API Docs (ReDoc):** http://127.0.0.1:8000/api/schema/redoc/
- **Admin Panel:** http://127.0.0.1:8000/admin/

## Admin Panel Access
Create a superuser (email is required and used as the login):
```sh
uv run --env-file .env python manage.py createsuperuser
```
Then log in at http://127.0.0.1:8000/admin/.

## Running Tests
```sh
uv run --env-file .env python manage.py test
```

## Notes
- For the full monorepo setup, see [`../README.md`](../README.md).
- Database schema details: [docs/DATABASE.md](../docs/DATABASE.md).