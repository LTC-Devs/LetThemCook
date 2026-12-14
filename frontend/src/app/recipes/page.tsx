export const instant = false;

import { fetchRecipeList, fetchUserSession } from "@/lib/api";
import RecipesClient from "@/components/recipes/RecipesClient";

const VALID_MEAL_TYPES = new Set(["breakfast", "dinner", "dessert", "other"]);

export default async function RecipesPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    page?: string;
    meal_type?: string;
    letter?: string;
  }>;
}) {
  const { q = "", page = "1", meal_type = "", letter = "" } = await searchParams;
  const numericPage = Math.max(1, Number(page) || 1);
  const activeMealType = VALID_MEAL_TYPES.has(meal_type) ? meal_type : "";
  const rawLetter = letter.trim().slice(0, 1);
  const activeLetter = /^\p{L}$/u.test(rawLetter)
    ? rawLetter.toLocaleUpperCase("pl-PL")
    : "";

  const [user, list] = await Promise.all([
    fetchUserSession(),
    fetchRecipeList(q, numericPage, activeMealType, activeLetter),
  ]);

  return (
    <RecipesClient
      user={user}
      initialQuery={q}
      selectedMealType={activeMealType}
      selectedLetter={activeLetter}
      data={list}
    />
  );
}