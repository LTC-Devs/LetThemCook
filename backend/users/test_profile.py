from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.authtoken.models import Token

from recipes.models import BaseUnit, Category, Ingredient, Recipe, RecipeItem
from users.models import UserSettings


class BlockedIngredientsTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.user = get_user_model().objects.create_user(email='blocked@example.com', password='testpass')
        cls.token = Token.objects.create(user=cls.user)
        cls.garlic = Ingredient.objects.create(canonical_name="czosnek", base_unit=BaseUnit.GRAM)
        cls.ham = Ingredient.objects.create(canonical_name="szynka", base_unit=BaseUnit.GRAM)
        cls.peanuts = Ingredient.objects.create(canonical_name="orzeszki ziemne", base_unit=BaseUnit.GRAM)

        dinner = Category.objects.create(name="Obiad", meal_type=Category.MealType.DINNER)
        cls.garlic_recipe = Recipe.objects.create(name="Z czosnkiem", category=dinner)
        RecipeItem.objects.create(recipe=cls.garlic_recipe, ingredient=cls.garlic, amount=10)
        cls.ham_recipe = Recipe.objects.create(name="Bez czosnku", category=dinner)
        RecipeItem.objects.create(recipe=cls.ham_recipe, ingredient=cls.ham, amount=100)
        cls.optional_recipe = Recipe.objects.create(name="Opcjonalny czosnek", category=dinner)
        RecipeItem.objects.create(recipe=cls.optional_recipe, ingredient=cls.garlic, is_optional=True)
        RecipeItem.objects.create(recipe=cls.optional_recipe, ingredient=cls.ham, amount=10)
        cls.unquantified_recipe = Recipe.objects.create(name="Czosnek do smaku", category=dinner)
        RecipeItem.objects.create(recipe=cls.unquantified_recipe, ingredient=cls.garlic)
        RecipeItem.objects.create(recipe=cls.unquantified_recipe, ingredient=cls.ham, amount=10)
        cls.alternative_recipe = Recipe.objects.create(name="Czosnek albo szynka", category=dinner)
        RecipeItem.objects.create(recipe=cls.alternative_recipe, ingredient=cls.garlic,
                                  amount=10, alternative_group="choice")
        RecipeItem.objects.create(recipe=cls.alternative_recipe, ingredient=cls.ham,
                                  amount=10, alternative_group="choice")

    def setUp(self):
        self.client.defaults['HTTP_AUTHORIZATION'] = f'Token {self.token.key}'

    def save_profile(self, blocked_ids, household_size=2, measurement_system="metric"):
        return self.client.put(
            "/api/profile/",
            data={
                "household_size": household_size,
                "measurement_system": measurement_system,
                "blocked_ingredient_ids": blocked_ids,
            },
            content_type="application/json",
        )

    def test_profile_is_empty_by_default_and_persisted_after_save(self):
        first = self.client.get("/api/profile/")
        self.assertEqual(first.status_code, 200)
        self.assertEqual(first.json()["blocked_ingredients"], [])

        saved = self.save_profile([self.peanuts.pk, self.garlic.pk], 3, "imperial")
        self.assertEqual(saved.status_code, 200)
        self.assertEqual({x["name"] for x in saved.json()["blocked_ingredients"]},
                         {"czosnek", "orzeszki ziemne"})

        again = self.client.get("/api/profile/").json()
        self.assertEqual(again["household_size"], 3)
        self.assertEqual(again["measurement_system"], "imperial")
        self.assertEqual(len(again["blocked_ingredients"]), 2)
        self.assertEqual(UserSettings.objects.get(user=self.user).default_servings, 3)

    def test_invalid_ingredient_does_not_replace_saved_preferences(self):
        self.assertEqual(self.save_profile([self.garlic.pk]).status_code, 200)
        invalid = self.save_profile([999999], household_size=8)
        self.assertEqual(invalid.status_code, 400)
        saved = self.client.get("/api/profile/").json()
        self.assertEqual([x["id"] for x in saved["blocked_ingredients"]], [self.garlic.pk])
        self.assertEqual(saved["household_size"], 2)
        # Current serializer intentionally deduplicates valid ingredient IDs.
        self.assertEqual(self.save_profile([self.garlic.pk, self.garlic.pk]).status_code, 200)
        self.assertEqual([x['id'] for x in self.client.get('/api/profile/').json()['blocked_ingredients']],
                         [self.garlic.pk])

    def test_blocked_ingredient_excludes_all_recipe_variants_before_scoring(self):
        self.save_profile([self.garlic.pk])
        response = self.client.get("/api/recommendations/?count=10")
        self.assertEqual(response.status_code, 200)
        ids = [row["id"] for row in response.json()["results"]]
        self.assertEqual(ids, [self.ham_recipe.pk])
        # Browsing the cookbook should remain available even for blocked recipes.
        self.assertEqual(self.client.get(f"/api/recipes/{self.garlic_recipe.pk}/").status_code, 200)

    def test_removing_block_restores_recipe_to_recommendations(self):
        self.save_profile([self.garlic.pk])
        self.assertNotIn(self.garlic_recipe.pk, [row["id"] for row in self.client.get(
            "/api/recommendations/?count=10").json()["results"]])
        self.assertEqual(self.save_profile([]).status_code, 200)
        ids = [row["id"] for row in self.client.get("/api/recommendations/?count=10").json()["results"]]
        self.assertIn(self.garlic_recipe.pk, ids)
        self.assertIn(self.optional_recipe.pk, ids)
        self.assertIn(self.unquantified_recipe.pk, ids)


class BlockedIngredientsAuthenticationTests(TestCase):
    def test_profile_requires_authentication(self):
        self.assertEqual(self.client.get("/api/profile/").status_code, 401)
        self.assertEqual(self.client.put("/api/profile/", data={}, content_type="application/json").status_code, 401)
