from django.contrib.auth import get_user_model
from django.test import TestCase

from recipes.models import BaseUnit, Ingredient, IngredientFeature
from .models import UserFeaturePref, UserSettings


class UserSettingsAndFeaturePrefTests(TestCase):
    def test_user_settings_and_feature_preferences(self):
        user = get_user_model().objects.create_user(
            email="someone@example.com", password="testpass"
        )
        settings = UserSettings.objects.create(user=user, default_servings=3)
        allergy = IngredientFeature.objects.create(
            name="soy", kind=IngredientFeature.Kind.ALLERGEN
        )
        diet = IngredientFeature.objects.create(
            name="vegan", kind=IngredientFeature.Kind.DIET
        )
        tomato = Ingredient.objects.create(
            canonical_name="tomato", base_unit=BaseUnit.GRAM
        )
        tomato.features.add(diet)
        settings.blocked_ingredients.add(tomato)

        allergy_pref = UserFeaturePref.objects.create(
            user=user, feature=allergy, level=UserFeaturePref.Level.ALLERGY
        )
        diet_pref = UserFeaturePref.objects.create(
            user=user, feature=diet, level=UserFeaturePref.Level.PREFER
        )

        self.assertEqual(user.settings.default_servings, 3)
        self.assertEqual(list(settings.blocked_ingredients.all()), [tomato])
        self.assertEqual(list(tomato.features.all()), [diet])
        self.assertEqual(
            list(user.feature_preferences.order_by("id")),
            [allergy_pref, diet_pref],
        )
