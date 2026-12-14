from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.test import TestCase
from django.utils import timezone

from recipes.models import BaseUnit, Ingredient, IngredientFeature, Recipe, RecipeItem
from users.models import UserFeaturePref, UserSettings
from .models import PlannedMeal, RecipeRating


class RecommendationsORMTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            email="chef@example.com", password="testpass"
        )
        self.settings = UserSettings.objects.create(user=self.user, default_servings=2)

    def _recipe(self, name, ingredient):
        recipe = Recipe.objects.create(name=name, base_servings=2)
        RecipeItem.objects.create(recipe=recipe, ingredient=ingredient, amount=Decimal("100"))
        return recipe

    def test_feature_preferences_and_recipe_ingredients(self):
        tomato = Ingredient.objects.create(canonical_name="tomato", base_unit=BaseUnit.GRAM)
        peanut = Ingredient.objects.create(canonical_name="peanuts", base_unit=BaseUnit.GRAM)
        allergy = IngredientFeature.objects.create(name="peanuts", kind=IngredientFeature.Kind.ALLERGEN)
        vegan = IngredientFeature.objects.create(name="vegan", kind=IngredientFeature.Kind.DIET)

        peanut.features.add(allergy)
        tomato.features.add(vegan)
        UserFeaturePref.objects.create(user=self.user, feature=allergy, level=UserFeaturePref.Level.ALLERGY)
        UserFeaturePref.objects.create(user=self.user, feature=vegan, level=UserFeaturePref.Level.PREFER)

        safe = self._recipe("Tomato soup", tomato)
        unsafe = self._recipe("Nut paste", peanut)

        self.assertIn(vegan, safe.items.get().ingredient.features.all())
        self.assertIn(allergy, unsafe.items.get().ingredient.features.all())
        self.assertEqual(self.user.feature_preferences.count(), 2)

    def test_recipe_rating_and_planned_meal_status_history(self):
        tomato = Ingredient.objects.create(canonical_name="tomato", base_unit=BaseUnit.GRAM)
        recipe = self._recipe("Tomato soup", tomato)

        rating = RecipeRating.objects.create(
            user=self.user, recipe=recipe, rating=RecipeRating.Value.LIKE
        )
        self.assertEqual(self.user.recipe_ratings.get(), rating)

        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                RecipeRating.objects.create(
                    user=self.user, recipe=recipe, rating=RecipeRating.Value.DISLIKE
                )

        today = timezone.localdate() + timedelta(days=1)
        planned = PlannedMeal.objects.create(
            user=self.user,
            recipe=recipe,
            planned_for=today,
            servings=self.settings.default_servings,
            status=PlannedMeal.Status.PLANNED,
        )
        planned.status = PlannedMeal.Status.COMPLETED
        planned.save()

        self.assertEqual(self.user.planned_meals.get().status, PlannedMeal.Status.COMPLETED)
        self.assertGreaterEqual(planned.status_events.count(), 2)
