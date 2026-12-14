# Frontend Overview

The web client lives in [frontend/](../frontend/) and is built with **Next.js 16**, **React 19**, **TypeScript**, and **Tailwind CSS**. It communicates exclusively with the Django REST API via server-side requests (`src/lib/django.ts`).

## Pages

- `/` — Home dashboard with recommended dinner recipes and upcoming planned meals
- `/recipes` & `/recipes/[id]` — Cookbook search, filtering, and recipe details
- `/pantry` — Pantry stock management, expiry status, and barcode (EAN) scanner
- `/shopping` — Computed shopping list from planned meals with one-click purchase to pantry
- `/profile` — Household size, measurement units, blocked ingredients, and dietary/allergy tags
- `/login` & `/register` — Email-based authentication

## Running Locally

Full stack with Docker:

```sh
cp template.env .env
docker compose up --build -d
```

Or run the frontend dev server directly against a running backend:

```sh
cd frontend
npm ci
npm run dev
```

App URL: `http://localhost:3000` (Django backend: `http://127.0.0.1:8000`).
