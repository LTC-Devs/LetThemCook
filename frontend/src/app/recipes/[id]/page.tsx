export const instant = false;

import { notFound } from "next/navigation";
import {
  fetchRecipeDetailWithStock,
  fetchUserProfile,
  fetchUserSession,
  resolveRecipePlannedMeal,
} from "@/lib/api";
import RecipeClient from "@/components/recipe/RecipeClient";

export default async function RecipePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ date?: string; meal_id?: string }>;
}) {
  const { id } = await params;
  const { date, meal_id } = await searchParams;

  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId < 1) {
    notFound();
  }

  const parsedMealId = meal_id ? Number(meal_id) : null;
  const [user, profile] = await Promise.all([
    fetchUserSession(),
    fetchUserProfile(),
  ]);

  const [recipe, plannedMeal] = await Promise.all([
    fetchRecipeDetailWithStock(numericId, profile.household_size),
    resolveRecipePlannedMeal(
      numericId,
      parsedMealId && Number.isInteger(parsedMealId) ? parsedMealId : null,
      date || null
    ),
  ]);

  if (!recipe) {
    notFound();
  }

  return (
    <RecipeClient
      key={recipe.id}
      initialRecipe={recipe}
      initialPlannedMeal={plannedMeal}
      targetDate={date || plannedMeal?.planned_for || null}
      isScheduledSlot={Boolean(date || parsedMealId)}
      user={user}
      profile={profile}
    />
  );
}