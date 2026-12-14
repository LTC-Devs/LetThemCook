from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone

from recipes.models import BaseUnit, Ingredient, Recipe, RecipeItem
from recommendations.models import PlannedMeal
from .repository import build_shopping_list


class ShoppingTests(TestCase):
    def test_shopping_lines_link_back_to_planned_recipe_ingredients(self):
        user = get_user_model().objects.create_user(
            email="buyer@example.com", password="testpass"
        )
        tomato = Ingredient.objects.create(
            canonical_name="tomato", base_unit=BaseUnit.PIECE
        )
        recipe = Recipe.objects.create(name="Tomato soup", base_servings=2)
        RecipeItem.objects.create(
            recipe=recipe, ingredient=tomato, amount=Decimal("2")
        )
        PlannedMeal.objects.create(
            user=user,
            recipe=recipe,
            servings=2,
            planned_for=timezone.localdate(),
            status=PlannedMeal.Status.PLANNED,
        )

        lines = build_shopping_list(user)
        self.assertEqual(len(lines), 1)
        self.assertEqual(lines[0].ingredient, tomato)
        self.assertEqual(lines[0].unit, BaseUnit.PIECE)
        self.assertEqual(lines[0].needed, Decimal("2"))
        self.assertEqual(lines[0].in_stock, Decimal("0"))
        self.assertEqual(lines[0].to_buy, Decimal("2"))
