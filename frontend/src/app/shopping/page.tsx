export const instant = false;

import {
  fetchIngredientCatalog,
  fetchShoppingList,
  fetchUserProfile,
  fetchUserSession,
} from "@/lib/api";
import ShoppingClient from "@/components/shopping/ShoppingClient";

export default async function ShoppingPage() {
  const [user, initialLines, catalog, profile] = await Promise.all([
    fetchUserSession(),
    fetchShoppingList(),
    fetchIngredientCatalog(),
    fetchUserProfile(),
  ]);

  return (
    <ShoppingClient
      initialLines={initialLines}
      catalog={catalog}
      measurementSystem={profile.measurement_system}
      user={user}
    />
  );
}