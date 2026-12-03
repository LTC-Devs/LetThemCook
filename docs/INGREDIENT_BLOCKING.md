# Blokowanie składników w rekomendacjach

## Zasady

W profilu zalogowanego użytkownika zapisuje **ID składników** z tabeli
`recipes_ingredient`, a nie tekstowe słowa kluczowe. Użytkownik może wprowadzić
nazwy po przecinkach, ale frontend wymaga dopasowania każdej nazwy do katalogu.

## Endpoint

- `GET /api/profile/` — wielkość gospodarstwa, system miar i lista blokowanych składników.
- `PUT /api/profile/` — nadpisanie ustawień, np.:

```json
{
  "household_size": 2,
  "measurement_system": "metric",
  "blocked_ingredient_ids": [5, 12]
}
```

## Ranking

`GET /api/recommendations/` odrzuca przed punktowaniem wszystkie przepisy,
które w tabeli `recipes_recipeitem` zawierają dowolny zablokowany składnik.

## Instalacja i testy

```bash
docker compose up --build -d
docker compose exec backend python manage.py test recommendations.test_scoring recommendations.test_api users.test_profile users.test_feature_prefs
```

## Wykluczanie etykiet składników (istniejący frontend)

Profil pozwala dodatkowo wybrać etykiety, np. `meat`, `milk`, `gluten`.
Dane zapisuje istniejące `POST /api/profile/feature-prefs/` (i usuwa `DELETE`).

- `allergy` oraz `avoid`: przepis z **jakimkolwiek** składnikiem opisanym tym
  tagiem jest odrzucany z rekomendacji jeszcze przed liczeniem score, także
  dla składników opcjonalnych, alternatywnych i bez podanej ilości.
- `dislike` / `prefer`: nie blokują przepisu; korygują jego score o -5 / +5
  za każdy dopasowany, unikalny tag.
- Blokada pojedynczego składnika nadal działa niezależnie od tagów.
- Filtrowanie dotyczy rekomendacji na obiady (`meal_type=dinner`), nie listy
  przepisów. Zmiana preferencji wpływa na **nowe** rekomendacje, a nie usuwa
  wcześniej zapisanych posiłków.

Tagowanie w `IngredientFeatureLink` pochodzi z aktualnych danych książki.
Składniki bez przypisanej etykiety nie zostaną przez nią rozpoznane; nie należy
traktować tego jako medycznego sprawdzenia bezpieczeństwa alergicznego.
