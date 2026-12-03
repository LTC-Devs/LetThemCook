export const instant = false;

import {
  fetchIngredientCatalog,
  fetchIngredientFeatures,
  fetchUserFeaturePrefs,
  fetchUserProfile,
  fetchUserSession,
} from "@/lib/api";
import ProfileClient from "@/components/profile/ProfileClient";

export default async function ProfilePage() {
  const [user, profile, catalog, features, featurePrefs] = await Promise.all([
    fetchUserSession(),
    fetchUserProfile(),
    fetchIngredientCatalog(),
    fetchIngredientFeatures(),
    fetchUserFeaturePrefs(),
  ]);

  return (
    <ProfileClient
      initialProfile={profile}
      catalog={catalog}
      features={features}
      initialFeaturePrefs={featurePrefs}
      user={user}
    />
  );
}