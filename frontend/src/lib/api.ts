"use server";

import { revalidatePath } from "next/cache";
import { DjangoApiError, fetchDjango } from "./django";
import { redirect } from "next/navigation";
import { buildUserSessionFromEmail, getAuthEmail, getAuthToken } from "./auth";
import type {
  ActionResult,
  CatalogIngredient,
  FeaturePrefLevel,
  IngredientFeature,
  MeasurementSystem,
  PantryItem,
  PlannedHomeMeal,
  PlannedMeal,
  PlannedMealStatus,
  ProductLookupResult,
  RecipeDetail,
  RecipeDetailWithStock,
  RecipeItemWithStock,
  RecipeListResponse,
  RecommendationResponse,
  ShoppingLine,
  UserFeaturePref,
  UserProfile,
  UserSession,
} from "./types";

const VALID_MEAL_TYPES = new Set(["breakfast", "dinner", "dessert", "other"]);

const HOME_CARD_PALETTE = [
  "bg-[#DCE6D0]",
  "bg-[#EAE3F2]",
  "bg-[#F3EBE1]",
  "bg-[#FDE4D8]",
  "bg-[#E2F0F9]",
  "bg-[#F4E3D0]",
];

const STATUS_PRIORITY: Record<PlannedMealStatus, number> = {
  completed: 3,
  planned: 2,
  proposed: 1,
  skipped: 0,
};

function getWarsawIsoDate(offsetDays = 0): string {
  const date = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Warsaw",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

function buildPantryStockMap(pantry: PantryItem[]): Map<string, number> {
  const availableByName = new Map<string, number>();
  for (const batch of pantry) {
    if (batch.expiry_status === "expired") continue;
    const key = batch.ingredient_name.toLowerCase();
    availableByName.set(key, (availableByName.get(key) || 0) + Number(batch.amount));
  }
  return availableByName;
}

function pickBestMealPerDate(meals: PlannedMeal[]): Map<string, PlannedMeal> {
  const byDate = new Map<string, PlannedMeal>();
  for (const meal of meals) {
    if (meal.status === "skipped") continue;
    const existing = byDate.get(meal.planned_for);
    if (
      !existing ||
      STATUS_PRIORITY[meal.status] > STATUS_PRIORITY[existing.status] ||
      (STATUS_PRIORITY[meal.status] === STATUS_PRIORITY[existing.status] &&
        meal.id > existing.id)
    ) {
      byDate.set(meal.planned_for, meal);
    }
  }
  return byDate;
}

// --- SESSION ---

export async function fetchUserSession(): Promise<UserSession> {
  const [token, email] = await Promise.all([getAuthToken(), getAuthEmail()]);
  if (!token) {
    redirect("/login");
  }
  return buildUserSessionFromEmail(email);
}

// --- RECOMMENDATIONS & RECIPES ---

export async function fetchRecommendations(
  count = 3,
  excludeIds: number[] = []
): Promise<RecommendationResponse> {
  const params = new URLSearchParams({ count: String(count) });
  if (excludeIds.length > 0) {
    params.set("exclude", excludeIds.slice(0, 30).join(","));
  }
  return fetchDjango<RecommendationResponse>(`/api/recommendations/?${params.toString()}`);
}

export async function fetchRecipeList(
  query = "",
  page = 1,
  mealType = "",
  letter = ""
): Promise<RecipeListResponse> {
  const params = new URLSearchParams({ page: String(Math.max(1, page)) });
  const cleanMealType = mealType.trim();
  const cleanLetter = letter.trim().slice(0, 1);

  if (VALID_MEAL_TYPES.has(cleanMealType)) {
    params.set("meal_type", cleanMealType);
  }
  if (/^\p{L}$/u.test(cleanLetter)) {
    params.set("letter", cleanLetter.toLocaleUpperCase("pl-PL"));
  }
  if (query.trim()) {
    params.set("q", query.trim().slice(0, 100));
  }

  return fetchDjango<RecipeListResponse>(`/api/recipes/?${params.toString()}`);
}

export async function fetchRecipeDetail(id: string | number): Promise<RecipeDetail | null> {
  try {
    return await fetchDjango<RecipeDetail>(`/api/recipes/${Number(id)}/`);
  } catch (err) {
    if (err instanceof DjangoApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}

export async function fetchRecipeDetailWithStock(
  id: string | number,
  householdSize: number
): Promise<RecipeDetailWithStock | null> {
  const [recipe, pantry] = await Promise.all([
    fetchRecipeDetail(id),
    fetchPantryItems(),
  ]);

  if (!recipe) return null;

  const availableByName = buildPantryStockMap(pantry);
  const baseServings = recipe.base_servings || householdSize || 1;
  const scaleFactor = householdSize / baseServings;

  const items: RecipeItemWithStock[] = recipe.items.map((item) => {
    const inStock = availableByName.get(item.ingredient.toLowerCase()) || 0;
    const rawQty = item.amount_max ?? item.amount;

    if (rawQty === null) {
      return {
        ...item,
        stock_status: inStock > 0 ? "available" : "unquantified",
      };
    }

    const needed = Number(rawQty) * scaleFactor;
    return {
      ...item,
      stock_status: inStock >= needed ? "available" : "missing",
    };
  });

  return {
    ...recipe,
    items,
  };
}

// --- PLANNED MEALS (/api/planned-meals/) ---

export async function fetchPlannedMeals(filters?: {
  start?: string;
  end?: string;
  status?: PlannedMealStatus;
}): Promise<PlannedMeal[]> {
  const params = new URLSearchParams();
  if (filters?.start) params.set("start", filters.start);
  if (filters?.end) params.set("end", filters.end);
  if (filters?.status) params.set("status", filters.status);
  const qs = params.toString();
  return fetchDjango<PlannedMeal[]>(qs ? `/api/planned-meals/?${qs}` : "/api/planned-meals/");
}

export async function fetchPlannedMealById(mealId: number): Promise<PlannedMeal | null> {
  if (!Number.isInteger(mealId) || mealId < 1) return null;
  try {
    return await fetchDjango<PlannedMeal>(`/api/planned-meals/${mealId}/`);
  } catch (err) {
    if (err instanceof DjangoApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}

export async function createPlannedMeal(payload: {
  recipe_id: number;
  servings?: number;
  planned_for?: string;
  status?: PlannedMealStatus;
}): Promise<ActionResult<PlannedMeal>> {
  try {
    const body: Record<string, unknown> = { recipe_id: payload.recipe_id };
    if (payload.servings !== undefined) {
      body.servings = Math.max(1, Math.min(99, Math.round(payload.servings)));
    }
    if (payload.planned_for) body.planned_for = payload.planned_for;
    if (payload.status) body.status = payload.status;

    const created = await fetchDjango<PlannedMeal>("/api/planned-meals/", {
      method: "POST",
      body: JSON.stringify(body),
    });
    revalidatePath("/");
    revalidatePath("/shopping");
    return { ok: true, data: created };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Nie udało się zapisać posiłku w planie.",
    };
  }
}

export async function updatePlannedMeal(
  mealId: number,
  payload: {
    recipe_id?: number;
    servings?: number;
    planned_for?: string;
    status?: PlannedMealStatus;
  }
): Promise<ActionResult<PlannedMeal>> {
  try {
    const body: Record<string, unknown> = {};
    if (payload.recipe_id !== undefined) body.recipe_id = payload.recipe_id;
    if (payload.servings !== undefined) {
      body.servings = Math.max(1, Math.min(99, Math.round(payload.servings)));
    }
    if (payload.planned_for !== undefined) body.planned_for = payload.planned_for;
    if (payload.status !== undefined) body.status = payload.status;

    const updated = await fetchDjango<PlannedMeal>(`/api/planned-meals/${mealId}/`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
    revalidatePath("/");
    revalidatePath("/shopping");
    return { ok: true, data: updated };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Nie udało się zaktualizować planu posiłku.",
    };
  }
}

export async function deletePlannedMeal(mealId: number): Promise<ActionResult> {
  try {
    await fetchDjango<null>(`/api/planned-meals/${mealId}/`, {
      method: "DELETE",
    });
    revalidatePath("/");
    revalidatePath("/shopping");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Nie udało się usunąć posiłku z planu.",
    };
  }
}

async function enrichMealsToHomeSlots(
  orderedMeals: PlannedMeal[],
  householdSize: number,
  pantryOverride?: PantryItem[]
): Promise<PlannedHomeMeal[]> {
  const recipeIds = [
    ...new Set(orderedMeals.filter((m) => m.status !== "completed").map((m) => m.recipe_id)),
  ];
  const [pantry, details, scores] = await Promise.all([
    pantryOverride ? Promise.resolve(pantryOverride) : fetchPantryItems(),
    Promise.all(orderedMeals.map((m) => fetchRecipeDetail(m.recipe_id))),
    recipeIds.length
      ? fetchDjango<RecommendationResponse>(
          `/api/recommendations/?count=${recipeIds.length}&include=${recipeIds.join(",")}`
        )
          .then((response) => response.results)
          .catch(() => [])
      : Promise.resolve([]),
  ]);

  const availableByName = buildPantryStockMap(pantry);
  const scoresById = new Map(scores.map((item) => [item.id, item]));

  return orderedMeals.map((meal, index) => {
    const detail = details[index];
    const servings = meal.servings || householdSize || 1;
    const baseServings = detail?.base_servings || servings;
    const scaleFactor = servings / baseServings;

    const ingredients = detail
      ? Array.from(new Set(detail.items.map((item) => item.ingredient)))
      : [];

    let missingCount = 0;
    if (detail) {
      for (const item of detail.items) {
        if (item.is_optional) continue;
        const rawQty = item.amount_max ?? item.amount;
        if (rawQty === null) continue;
        const inStock = availableByName.get(item.ingredient.toLowerCase()) || 0;
        if (inStock < Number(rawQty) * scaleFactor) {
          missingCount += 1;
        }
      }
    }

    return {
      id: meal.recipe_id,
      meal_id: meal.id,
      name: detail?.name || meal.recipe_name,
      base_servings: detail?.base_servings ?? null,
      category: detail?.category ?? null,
      ingredients,
      missing_ingredients_count: missingCount,
      score: meal.status !== "completed" ? scoresById.get(meal.recipe_id)?.score : undefined,
      score_breakdown:
        meal.status !== "completed"
          ? scoresById.get(meal.recipe_id)?.score_breakdown
          : undefined,
      target_date: meal.planned_for,
      status: meal.status,
      servings: meal.servings,
      bgColor:
        index > 0
          ? HOME_CARD_PALETTE[(index - 1) % HOME_CARD_PALETTE.length]
          : undefined,
    };
  });
}

// Returns 3-day slots if all dates exist; scoring is limited to those recipe IDs.
export async function fetchExistingHomeMealPlan(
  householdSize: number,
  pantry?: PantryItem[]
): Promise<PlannedHomeMeal[] | null> {
  const dates = [getWarsawIsoDate(0), getWarsawIsoDate(1), getWarsawIsoDate(2)];
  const meals = await fetchPlannedMeals({ start: dates[0], end: dates[2] });
  const byDate = pickBestMealPerDate(meals);

  if (dates.some((date) => !byDate.has(date))) {
    return null;
  }

  const orderedMeals = dates.map((date) => byDate.get(date)!);
  return enrichMealsToHomeSlots(orderedMeals, householdSize, pantry);
}

// Client-triggered seeding on the first visit of the day: creates missing slots in PostgreSQL
// with status="proposed" so they persist across refreshes/devices without cluttering /shopping.
export async function loadOrSeedHomeMealPlan(
  dates: string[],
  householdSize: number
): Promise<PlannedHomeMeal[]> {
  if (dates.length === 0) return [];

  const sortedDates = [...dates].sort();
  const existingMeals = await fetchPlannedMeals({
    start: sortedDates[0],
    end: sortedDates[sortedDates.length - 1],
  });
  const byDate = pickBestMealPerDate(existingMeals);

  const missingDates = sortedDates.filter((date) => !byDate.has(date));
  if (missingDates.length > 0) {
    const existingRecipeIds = Array.from(
      new Set(Array.from(byDate.values()).map((m) => m.recipe_id))
    );
    const recs = await fetchRecommendations(missingDates.length, existingRecipeIds);

    for (let i = 0; i < missingDates.length; i++) {
      const rec = recs.results[i];
      if (!rec) continue;
      const created = await fetchDjango<PlannedMeal>("/api/planned-meals/", {
        method: "POST",
        body: JSON.stringify({
          recipe_id: rec.id,
          servings: Math.max(1, Math.min(99, Math.round(householdSize))),
          planned_for: missingDates[i],
          status: "proposed",
        }),
      });
      byDate.set(missingDates[i], created);
    }
  }

  const orderedMeals = sortedDates
    .map((date) => byDate.get(date))
    .filter((m): m is PlannedMeal => Boolean(m));

  return enrichMealsToHomeSlots(orderedMeals, householdSize);
}

export async function reshuffleHomeSlot(
  mealId: number,
  excludeIds: number[],
  fallbackExcludeIds: number[],
  householdSize: number
): Promise<ActionResult<PlannedHomeMeal>> {
  try {
    let recs = await fetchRecommendations(1, excludeIds);
    if (recs.results.length === 0 && fallbackExcludeIds.length > 0) {
      recs = await fetchRecommendations(1, fallbackExcludeIds);
    }
    const replacement = recs.results[0];
    if (!replacement) {
      return { ok: false, error: "Brak innych przepisów do zaproponowania." };
    }

    const updated = await fetchDjango<PlannedMeal>(`/api/planned-meals/${mealId}/`, {
      method: "PATCH",
      body: JSON.stringify({
        recipe_id: replacement.id,
        servings: Math.max(1, Math.min(99, Math.round(householdSize))),
      }),
    });

    const [enriched] = await enrichMealsToHomeSlots([updated], householdSize);

    revalidatePath("/");
    return {
      ok: true,
      data: enriched ?? {
        ...replacement,
        meal_id: updated.id,
        target_date: updated.planned_for,
        status: updated.status,
        servings: updated.servings,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Nie udało się pobrać nowej propozycji.",
    };
  }
}

export async function reshuffleRecipePlannedMeal(
  mealId: number,
  excludeIds: number[],
  fallbackExcludeIds: number[],
  householdSize: number
): Promise<ActionResult<{ recipeId: number; plannedMeal: PlannedMeal }>> {
  try {
    let recs = await fetchRecommendations(1, excludeIds);
    if (recs.results.length === 0 && fallbackExcludeIds.length > 0) {
      recs = await fetchRecommendations(1, fallbackExcludeIds);
    }
    const next = recs.results[0];
    if (!next) {
      return { ok: false, error: "Brak kolejnych rekomendacji do wylosowania." };
    }

    const updatedMeal = await fetchDjango<PlannedMeal>(`/api/planned-meals/${mealId}/`, {
      method: "PATCH",
      body: JSON.stringify({
        recipe_id: next.id,
        servings: Math.max(1, Math.min(99, Math.round(householdSize))),
      }),
    });

    revalidatePath("/");
    return { ok: true, data: { recipeId: next.id, plannedMeal: updatedMeal } };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Błąd podczas losowania przepisu.",
    };
  }
}

export async function resolveRecipePlannedMeal(
  recipeId: number,
  mealIdParam?: number | null,
  dateParam?: string | null
): Promise<PlannedMeal | null> {
  if (mealIdParam) {
    const meal = await fetchPlannedMealById(mealIdParam);
    if (meal && meal.recipe_id === recipeId) {
      return meal;
    }
  }

  if (dateParam) {
    const dayMeals = await fetchPlannedMeals({ start: dateParam, end: dateParam });
    const matching = dayMeals
      .filter((m) => m.recipe_id === recipeId && m.status !== "skipped")
      .sort((a, b) => STATUS_PRIORITY[b.status] - STATUS_PRIORITY[a.status] || b.id - a.id);
    if (matching[0]) return matching[0];
  }

  // Fallback for direct cookbook opens: check if this recipe is already planned from today onwards
  const upcomingPlanned = await fetchPlannedMeals({
    start: getWarsawIsoDate(0),
    status: "planned",
  });
  return upcomingPlanned.find((m) => m.recipe_id === recipeId) ?? null;
}

// --- PANTRY & BARCODE LOOKUP ---

export async function fetchPantryItems(): Promise<PantryItem[]> {
  return fetchDjango<PantryItem[]>("/api/pantry/");
}

export async function fetchIngredientCatalog(): Promise<CatalogIngredient[]> {
  return fetchDjango<CatalogIngredient[]>("/api/pantry/ingredients/");
}

export async function createPantryItem(payload: {
  ingredient_id: number;
  amount: number;
  expires_on?: string | null;
}): Promise<ActionResult<PantryItem>> {
  try {
    const created = await fetchDjango<PantryItem>("/api/pantry/", {
      method: "POST",
      body: JSON.stringify({
        ingredient_id: payload.ingredient_id,
        amount: String(payload.amount),
        expires_on: payload.expires_on || null,
      }),
    });
    revalidatePath("/pantry");
    revalidatePath("/shopping");
    revalidatePath("/");
    return { ok: true, data: created };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Nie udało się dodać produktu do spiżarni.",
    };
  }
}

export async function updatePantryItem(
  itemId: number,
  payload: {
    ingredient_id?: number;
    amount?: number;
    expires_on?: string | null;
  }
): Promise<ActionResult<PantryItem>> {
  try {
    const body: Record<string, unknown> = {};
    if (payload.ingredient_id !== undefined) body.ingredient_id = payload.ingredient_id;
    if (payload.amount !== undefined) body.amount = String(payload.amount);
    if (payload.expires_on !== undefined) body.expires_on = payload.expires_on || null;

    const updated = await fetchDjango<PantryItem>(`/api/pantry/${itemId}/`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
    revalidatePath("/pantry");
    revalidatePath("/shopping");
    revalidatePath("/");
    return { ok: true, data: updated };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Nie udało się zaktualizować pozycji.",
    };
  }
}

export async function deletePantryItem(itemId: number): Promise<ActionResult> {
  try {
    await fetchDjango<{ removed: boolean }>(`/api/pantry/${itemId}/`, {
      method: "DELETE",
    });
    revalidatePath("/pantry");
    revalidatePath("/shopping");
    revalidatePath("/");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Nie udało się usunąć pozycji.",
    };
  }
}

export async function lookupProductByEan(ean: string): Promise<ProductLookupResult> {
  const cleanEan = ean.trim();
  if (!/^\d{8,14}$/.test(cleanEan)) {
    return {
      ok: false,
      status: 400,
      ean: cleanEan,
      error: "Kod EAN musi składać się z 8 do 14 cyfr.",
    };
  }

  try {
    const data = await fetchDjango<{
      ean: string;
      upstream_data: ProductLookupResult["upstream_data"];
      matches: { id: number; data: string }[];
    }>(`/api/products/lookup/?ean=${encodeURIComponent(cleanEan)}`, {
      redirectOn401: false,
    });

    return {
      ok: true,
      status: 200,
      ean: data.ean,
      upstream_data: data.upstream_data,
      matches: data.matches || [],
    };
  } catch (err) {
    const status = err instanceof DjangoApiError ? err.status : 500;
    let error = "Nie udało się rozpoznać kodu kreskowego. Wybierz składnik ręcznie poniżej.";
    if (status === 404) {
      error = "Nie znaleziono produktu dla tego kodu EAN. Wybierz składnik ręcznie poniżej.";
    } else if (status === 400) {
      error = "Nieprawidłowy kod EAN (wymagane 8–14 cyfr).";
    } else if (status === 502 || status === 503) {
      error = "Usługa wyszukiwania kodów EAN jest chwilowo niedostępna. Dodaj składnik ręcznie.";
    }
    return { ok: false, status, ean: cleanEan, error };
  }
}

// --- SHOPPING ---

export async function fetchShoppingList(): Promise<ShoppingLine[]> {
  return fetchDjango<ShoppingLine[]>("/api/shopping/");
}

export async function purchaseShoppingItems(
  ingredientIds: number[]
): Promise<ActionResult<{ added: number }>> {
  try {
    const result = await fetchDjango<{ added: number }>("/api/shopping/purchase/", {
      method: "POST",
      body: JSON.stringify({ ingredient_ids: ingredientIds }),
    });
    revalidatePath("/shopping");
    revalidatePath("/pantry");
    revalidatePath("/");
    return { ok: true, data: result };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Nie udało się przenieść produktów do spiżarni.",
    };
  }
}

// --- PROFILE ---

export async function fetchUserProfile(): Promise<UserProfile> {
  return fetchDjango<UserProfile>("/api/profile/");
}

export async function updateUserProfile(payload: {
  household_size: number;
  measurement_system: MeasurementSystem;
  blocked_ingredient_ids: number[];
}): Promise<ActionResult<UserProfile>> {
  try {
    const updated = await fetchDjango<UserProfile>("/api/profile/", {
      method: "PUT",
      body: JSON.stringify({
        household_size: Math.max(1, Math.min(99, Math.round(payload.household_size))),
        measurement_system: payload.measurement_system,
        blocked_ingredient_ids: payload.blocked_ingredient_ids,
      }),
    });
    revalidatePath("/profile");
    revalidatePath("/");
    revalidatePath("/pantry");
    revalidatePath("/shopping");
    return { ok: true, data: updated };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Nie udało się zapisać preferencji.",
    };
  }
}

export async function fetchIngredientFeatures(): Promise<IngredientFeature[]> {
  try {
    return await fetchDjango<IngredientFeature[]>("/api/profile/features/");
  } catch (err) {
    if (err instanceof DjangoApiError && err.status === 404) {
      return [];
    }
    throw err;
  }
}

export async function fetchUserFeaturePrefs(): Promise<UserFeaturePref[]> {
  try {
    return await fetchDjango<UserFeaturePref[]>("/api/profile/feature-prefs/");
  } catch (err) {
    if (err instanceof DjangoApiError && err.status === 404) {
      return [];
    }
    throw err;
  }
}

export async function saveUserFeaturePrefs(changes: {
  upsert: { feature_id: number; level: FeaturePrefLevel }[];
  remove: number[];
}): Promise<ActionResult<UserFeaturePref[]>> {
  try {
    await Promise.all([
      ...changes.upsert.map(({ feature_id, level }) =>
        fetchDjango<UserFeaturePref>("/api/profile/feature-prefs/", {
          method: "POST",
          body: JSON.stringify({ feature_id, level }),
        })
      ),
      ...changes.remove.map(async (featureId) => {
        try {
          await fetchDjango<{ removed: boolean }>(`/api/profile/feature-prefs/${featureId}/`, {
            method: "DELETE",
          });
        } catch (err) {
          if (err instanceof DjangoApiError && err.status === 404) {
            return;
          }
          throw err;
        }
      }),
    ]);

    const fresh = await fetchUserFeaturePrefs();
    revalidatePath("/profile");
    revalidatePath("/");
    return { ok: true, data: fresh };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Nie udało się zapisać preferencji alergii i diety.",
    };
  }
}