"""End-to-end scoring checks against actual Recipe and Pantry tables."""
from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone

from pantry.models import PantryItem
from products.models import Product
from recipes.models import Category, Ingredient, IngredientFeature, BaseUnit, Recipe, RecipeItem
from rest_framework.authtoken.models import Token
from users.models import UserFeaturePref, UserSettings


class RecommendationApiTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.user = get_user_model().objects.create_user(email='recommendations@example.com', password='testpass')
        cls.token = Token.objects.create(user=cls.user)
        cls.eggplant = Ingredient.objects.create(canonical_name='bakłażany', base_unit=BaseUnit.GRAM)
        cls.ham = Ingredient.objects.create(canonical_name='szynka', base_unit=BaseUnit.GRAM)
        dinner = Category.objects.create(name='Obiady', meal_type=Category.MealType.DINNER)
        cls.meat_feature = IngredientFeature.objects.create(name='meat', kind=IngredientFeature.Kind.DIET)
        cls.ham.features.add(cls.meat_feature)
        cls.eggplant_recipe = Recipe.objects.create(name='Bakłażany pieczone', category=dinner)
        RecipeItem.objects.create(recipe=cls.eggplant_recipe, ingredient=cls.eggplant, amount=500)
        cls.ham_recipe = Recipe.objects.create(name='Kanapki', base_servings=1, category=dinner)
        RecipeItem.objects.create(recipe=cls.ham_recipe, ingredient=cls.ham, amount=100)

    def setUp(self):
        self.client.defaults['HTTP_AUTHORIZATION'] = f'Token {self.token.key}'

    def stock(self, ingredient, amount, expires_at=None):
        product, _ = Product.objects.get_or_create(
            ingredient=ingredient, ean='',
            defaults={'full_name': ingredient.canonical_name, 'normalised_amount': 1},
        )
        return PantryItem.objects.create(
            user=self.user, product=product, amount=amount, expires_at=expires_at,
        )

    def test_full_match_outweighs_missing_ingredient(self):
        self.stock(self.eggplant, 500)
        response = self.client.get('/api/recommendations/?count=2')
        self.assertEqual(response.status_code, 200)
        results = response.json()['results']
        self.assertEqual([r['id'] for r in results], [self.eggplant_recipe.pk, self.ham_recipe.pk])
        self.assertEqual(results[0]['score'], 85)
        self.assertEqual(results[1]['score'], 0)
        self.assertEqual(results[0]['score_breakdown'], {
            'availability': 60, 'few_missing': 25, 'expiry': 0, 'preferences': 0,
        })

    def test_include_scores_only_requested_eligible_recipes(self):
        self.stock(self.eggplant, 500)
        url = f'/api/recommendations/?include={self.eggplant_recipe.pk}&count=1'
        results = self.client.get(url).json()['results']
        self.assertEqual([row['id'] for row in results], [self.eggplant_recipe.pk])
        self.assertEqual(results[0]['score'], 85)
        UserSettings.objects.create(user=self.user).blocked_ingredients.add(self.eggplant)
        self.assertEqual(self.client.get(url).json()['results'], [])
        self.assertEqual(self.client.get('/api/recommendations/?include=').json()['results'], [])

    def test_expiring_stock_boosts_ranking(self):
        self.stock(self.eggplant, 500, expires_at=timezone.now() + timedelta(hours=12))
        self.stock(self.ham, 100)
        results = self.client.get('/api/recommendations/?count=2').json()['results']
        self.assertEqual(results[0]['id'], self.eggplant_recipe.pk)
        self.assertEqual(results[0]['score'], 100)
        self.assertEqual(results[1]['score'], 85)

    def test_expired_stock_ignored(self):
        self.stock(self.eggplant, 500, expires_at=timezone.now() - timedelta(hours=1))
        results = self.client.get('/api/recommendations/?count=2').json()['results']
        first = next(item for item in results if item['id'] == self.eggplant_recipe.pk)
        self.assertEqual(first['score'], 0)

    def test_strict_feature_preferences_exclude_tagged_recipes(self):
        for level in (UserFeaturePref.Level.AVOID, UserFeaturePref.Level.ALLERGY):
            saved = self.client.post('/api/profile/feature-prefs/',
                                     data={'feature_id': self.meat_feature.pk, 'level': level},
                                     content_type='application/json')
            self.assertIn(saved.status_code, [200, 201])
            results = self.client.get('/api/recommendations/?count=10').json()['results']
            self.assertEqual([row['id'] for row in results], [self.eggplant_recipe.pk])

        self.assertEqual(self.client.delete(
            f'/api/profile/feature-prefs/{self.meat_feature.pk}/').status_code, 200)
        results = self.client.get('/api/recommendations/?count=10').json()['results']
        self.assertIn(self.ham_recipe.pk, [row['id'] for row in results])

    def test_feature_exclusions_include_optional_alternative_and_unquantified_ingredients(self):
        tagged_optional = Recipe.objects.create(name='Optional meat', category=self.ham_recipe.category)
        RecipeItem.objects.create(recipe=tagged_optional, ingredient=self.ham, is_optional=True)
        RecipeItem.objects.create(recipe=tagged_optional, ingredient=self.eggplant, amount=100)
        tagged_alternative = Recipe.objects.create(name='Alternative meat', category=self.ham_recipe.category)
        RecipeItem.objects.create(recipe=tagged_alternative, ingredient=self.ham,
                                  alternative_group='choice', amount=100)
        RecipeItem.objects.create(recipe=tagged_alternative, ingredient=self.eggplant,
                                  alternative_group='choice', amount=100)
        tagged_unquantified = Recipe.objects.create(name='Meat to taste', category=self.ham_recipe.category)
        RecipeItem.objects.create(recipe=tagged_unquantified, ingredient=self.ham)
        RecipeItem.objects.create(recipe=tagged_unquantified, ingredient=self.eggplant, amount=100)

        UserFeaturePref.objects.create(
            user=self.user, feature=self.meat_feature, level=UserFeaturePref.Level.AVOID,
        )
        results = self.client.get('/api/recommendations/?count=10').json()['results']
        self.assertEqual([row['id'] for row in results], [self.eggplant_recipe.pk])
        # The strict filter applies to recommendations, not the public recipe catalogue.
        self.assertEqual(self.client.get(f'/api/recipes/{tagged_optional.pk}/').status_code, 200)

    def test_liked_and_disliked_features_modify_score_by_five(self):
        self.stock(self.ham, 50)
        preference = UserFeaturePref.objects.create(
            user=self.user, feature=self.meat_feature, level=UserFeaturePref.Level.PREFER,
        )
        liked = self.client.get('/api/recommendations/?count=10').json()['results'][0]
        self.assertEqual(liked['id'], self.ham_recipe.pk)
        self.assertEqual(liked['score'], 35)
        self.assertEqual(liked['score_breakdown']['preferences'], 5)

        preference.level = UserFeaturePref.Level.DISLIKE
        preference.save(update_fields=['level'])
        disliked = next(row for row in self.client.get('/api/recommendations/?count=10').json()['results']
                        if row['id'] == self.ham_recipe.pk)
        self.assertEqual(disliked['score'], 25)
        self.assertEqual(disliked['score_breakdown']['preferences'], -5)

        preference.level = UserFeaturePref.Level.PREFER
        preference.save(update_fields=['level'])
        self.stock(self.ham, 50)
        liked_full = next(row for row in self.client.get('/api/recommendations/?count=10').json()['results']
                          if row['id'] == self.ham_recipe.pk)
        self.assertEqual(liked_full['score'], 90)

    def test_individual_ingredient_block_still_works_together_with_features(self):
        settings = UserSettings.objects.create(user=self.user)
        settings.blocked_ingredients.add(self.eggplant)
        UserFeaturePref.objects.create(
            user=self.user, feature=self.meat_feature, level=UserFeaturePref.Level.AVOID,
        )
        self.assertEqual(self.client.get('/api/recommendations/?count=10').json()['results'], [])

    def test_exclusions_and_private_recipes(self):
        from django.contrib.auth import get_user_model
        private_user = get_user_model().objects.create_user(email='other-user@example.com', password='testpass')
        Recipe.objects.create(name='Prywatny przepis', owner=private_user)
        response = self.client.get(f'/api/recommendations/?exclude={self.eggplant_recipe.pk}&count=2')
        self.assertEqual([r['id'] for r in response.json()['results']], [self.ham_recipe.pk])


class RecommendationAuthenticationTests(TestCase):
    def test_unauthenticated_requests_are_rejected(self):
        self.assertEqual(self.client.get('/api/recommendations/').status_code, 401)
