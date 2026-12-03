export const instant = false;

import {
  fetchIngredientCatalog,
  fetchPantryItems,
  fetchUserProfile,
  fetchUserSession,
} from "@/lib/api";
import PantryClient from "@/components/pantry/PantryClient";

export default async function PantryPage() {
  const [user, initialItems, catalog, profile] = await Promise.all([
    fetchUserSession(),
    fetchPantryItems(),
    fetchIngredientCatalog(),
    fetchUserProfile(),
  ]);

  return (
    <PantryClient
      initialItems={initialItems}
      catalog={catalog}
      measurementSystem={profile.measurement_system}
      user={user}
    />
  );
}