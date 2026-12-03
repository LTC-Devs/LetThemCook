export type MeasurementSystem = "metric" | "imperial";

export type BaseUnit = "g" | "ml" | "pcs";

export type ExpiryStatus = "none" | "fresh" | "soon" | "expired";

export type PlannedMealStatus = "proposed" | "planned" | "completed" | "skipped";

export type FeaturePrefLevel = "allergy" | "avoid" | "dislike" | "prefer";

export interface IngredientFeature {
  id: number;
  name: string;
  kind: string;
}

export interface UserFeaturePref {
  feature_id: number;
  feature_name: string;
  feature_kind: string;
  level: FeaturePrefLevel;
}

export interface UserSession {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
}

export interface BlockedIngredient {
  id: number;
  name: string;
}

export interface UserProfile {
  household_size: number;
  measurement_system: MeasurementSystem;
  blocked_ingredients: BlockedIngredient[];
}

export interface CatalogIngredient {
  id: number;
  name: string;
  unit: BaseUnit;
}

export interface PantryItem {
  id: number;
  ingredient_id: number;
  ingredient_name: string;
  amount: string | number;
  unit: BaseUnit;
  expires_on: string | null;
  expiry_status: ExpiryStatus;
}

export interface ShoppingLine {
  ingredient_id: number;
  ingredient_name: string;
  needed: string | number;
  in_stock: string | number;
  to_buy: string | number;
  unit: BaseUnit;
}

export interface ManualShoppingItem {
  local_id: string;
  ingredient_id: number;
  ingredient_name: string;
  amount_base: number;
  unit: BaseUnit;
}

export interface RecipeListItem {
  id: number;
  name: string;
  base_servings: number | null;
  category: string | null;
}

export interface RecipeListResponse {
  count: number;
  page: number;
  pages: number;
  results: RecipeListItem[];
}

export interface RecipeItem {
  id: number;
  ingredient: string;
  amount: string | null;
  amount_max: string | null;
  unit: BaseUnit;
  quantity_note: string;
  group: string;
  alternative_group: string;
  is_optional: boolean;
}

export interface RecipeItemWithStock extends RecipeItem {
  stock_status: "available" | "missing" | "unquantified";
}

export interface RecipeDetail {
  id: number;
  name: string;
  base_servings: number | null;
  category: string | null;
  steps: string[];
  items: RecipeItem[];
}

export interface RecipeDetailWithStock extends Omit<RecipeDetail, "items"> {
  items: RecipeItemWithStock[];
}

export interface RecommendationItem {
  id: number;
  name: string;
  base_servings: number | null;
  category: string | null;
  score?: number;
  score_breakdown?: {
    availability: number;
    few_missing: number;
    expiry: number;
    preferences: number;
  };
  ingredients: string[];
  missing_ingredients_count: number;
}

export interface RecommendationResponse {
  count?: number;
  has_pantry_stock?: boolean;
  results: RecommendationItem[];
}

export interface PlannedMeal {
  id: number;
  recipe_id: number;
  recipe_name: string;
  servings: number;
  planned_for: string;
  status: PlannedMealStatus;
  proposed_at: string;
}

export interface PlannedHomeMeal extends RecommendationItem {
  meal_id: number;
  target_date: string;
  status: PlannedMealStatus;
  servings: number;
  bgColor?: string;
}

export interface ProductLookupResult {
  ok: boolean;
  status: number;
  ean: string;
  upstream_data?: {
    product_name?: string | null;
    product_name_pl?: string | null;
    generic_name?: string | null;
    generic_name_pl?: string | null;
    [key: string]: unknown;
  };
  matches?: { id: number; data: string }[];
  error?: string;
}

export interface ActionResult<T = undefined> {
  ok: boolean;
  data?: T;
  error?: string;
}
