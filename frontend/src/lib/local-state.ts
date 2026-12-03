import type { ManualShoppingItem } from "./types";

// TEMPORARY (Decision 3A — ratings only):
// Planned meals and cooking completion now live in Django (/api/planned-meals/),
// but Django still has no RecipeRating endpoint.
const MEAL_RATINGS_KEY = "ltc_temp_meal_ratings_v1";

// TEMPORARY (Decision 6C):
// Django's /api/shopping/ is computed-only (POST returns 405), so manually added
// shopping items stay in localStorage until migrated to PostgreSQL via POST /api/pantry/.
const MANUAL_SHOPPING_KEY = "ltc_temp_manual_shopping_v1";

// Client-only developer toggle for showing recipe recommendation score breakdowns
const DEBUG_SCORE_KEY = "ltc_debug_show_score_v1";
export const DEBUG_SCORE_EVENT = "ltc:debug-score-change";

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function readJson<T>(key: string, fallback: T): T {
  if (!isBrowser()) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export function getMealRating(mealId: number): boolean | null {
  const map = readJson<Record<string, boolean>>(MEAL_RATINGS_KEY, {});
  const value = map[String(mealId)];
  return typeof value === "boolean" ? value : null;
}

export function saveMealRating(mealId: number, liked: boolean): void {
  const map = readJson<Record<string, boolean>>(MEAL_RATINGS_KEY, {});
  map[String(mealId)] = liked;
  writeJson(MEAL_RATINGS_KEY, map);
}

export function loadManualShoppingItems(): ManualShoppingItem[] {
  return readJson<ManualShoppingItem[]>(MANUAL_SHOPPING_KEY, []);
}

export function saveManualShoppingItems(items: ManualShoppingItem[]): void {
  writeJson(MANUAL_SHOPPING_KEY, items);
}

export function getShowDebugScore(): boolean {
  if (!isBrowser()) return false;
  try {
    return window.localStorage.getItem(DEBUG_SCORE_KEY) === "true";
  } catch {
    return false;
  }
}

export function setShowDebugScore(enabled: boolean): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(DEBUG_SCORE_KEY, enabled ? "true" : "false");
    window.dispatchEvent(new CustomEvent(DEBUG_SCORE_EVENT, { detail: enabled }));
  } catch {
    // Ignore storage quota errors
  }
}