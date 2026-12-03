export const instant = false;

import {
  fetchExistingHomeMealPlan,
  fetchPantryItems,
  fetchUserProfile,
  fetchUserSession,
} from "@/lib/api";
import HomeClient from "@/components/home/HomeClient";

export default async function Home() {
  const [user, profile, pantry] = await Promise.all([
    fetchUserSession(),
    fetchUserProfile(),
    fetchPantryItems(),
  ]);

  const initialSlots = await fetchExistingHomeMealPlan(profile.household_size, pantry);

  const hasPantryStock = pantry.some(
    (item) => item.expiry_status !== "expired" && Number(item.amount) > 0
  );

  return (
    <HomeClient
      user={user}
      initialSlots={initialSlots}
      hasPantryStock={hasPantryStock}
      householdSize={profile.household_size}
    />
  );
}