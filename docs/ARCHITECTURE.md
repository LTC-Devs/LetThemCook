# Let Them Cook (LTC) — Architecture Overview

```text
frontend/           Next.js 16 + React 19 web app (App Router, Tailwind CSS)
   │ HTTP/JSON (server-side API calls, token auth)
   
backend/            Django + DRF REST API
   ├── accounts/          Email-based user accounts & token auth
   ├── users/             Household size, units, blocked ingredients & dietary prefs
   ├── recipes/           Cookbook catalog, categories, ingredients & tags
   ├── products/          Product catalog & Open Food Facts EAN lookup
   ├── pantry/            Stock batches & expiry tracking (pghistory)
   ├── recommendations/   0–100 recipe scoring & meal planning
   └── shopping/          Dynamic shopping list (planned meals minus pantry stock)
   │ SQL (Django ORM)
   
database           PostgreSQL 15 (via compose.yaml or backend/test-db/compose.yaml)
```
