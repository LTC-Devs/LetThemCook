"""Planned meal CRUD against an authenticated user."""
from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import Client, TestCase
from django.utils import timezone
from rest_framework.authtoken.models import Token

from recipes.models import BaseUnit, Ingredient, Recipe, RecipeItem
from users.models import UserSettings
from .models import PlannedMeal


class PlannedMealApiTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.user = get_user_model().objects.create_user(
            email='planner@example.com', password='testpassword123',
        )
        cls.token = Token.objects.create(user=cls.user)
        cls.ham = Ingredient.objects.create(canonical_name='szynka', base_unit=BaseUnit.GRAM)
        cls.recipe = Recipe.objects.create(name='Kanapka', base_servings=1)
        RecipeItem.objects.create(recipe=cls.recipe, ingredient=cls.ham, amount=100)
        cls.other_recipe = Recipe.objects.create(name='Zupa', base_servings=2)

    def setUp(self):
        self.client = Client(headers={'Authorization': f'Token {self.token.key}'})

    def create(self, **data):
        return self.client.post(
            '/api/planned-meals/', {'recipe_id': self.recipe.pk, **data}, content_type='application/json',
        )

    def test_full_crud_cycle(self):
        tomorrow = timezone.localdate() + timedelta(days=1)
        created = self.create(servings=2, planned_for=tomorrow.isoformat())
        self.assertEqual(created.status_code, 201, created.content)
        body = created.json()
        self.assertEqual(
            (body['recipe_id'], body['recipe_name'], body['servings'], body['planned_for'], body['status']),
            (self.recipe.pk, 'Kanapka', 2, tomorrow.isoformat(), 'planned'),
        )
        url = f"/api/planned-meals/{body['id']}/"

        self.assertEqual(self.client.get(url).json(), body)
        self.assertEqual(self.client.get('/api/planned-meals/').json(), [body])

        updated = self.client.patch(
            url, {'recipe_id': self.other_recipe.pk, 'servings': 4, 'status': 'completed'},
            content_type='application/json',
        )
        self.assertEqual(updated.status_code, 200, updated.content)
        self.assertEqual(
            (updated.json()['recipe_name'], updated.json()['servings'], updated.json()['status']),
            ('Zupa', 4, 'completed'),
        )

        self.assertEqual(self.client.delete(url).status_code, 204)
        self.assertEqual(self.client.get(url).status_code, 404)
        self.assertFalse(PlannedMeal.objects.exists())

    def test_create_defaults(self):
        UserSettings.objects.create(user=self.user, default_servings=3)
        body = self.create().json()
        self.assertEqual(body['servings'], 3)
        self.assertEqual(body['planned_for'], timezone.localdate().isoformat())
        self.assertEqual(body['status'], 'planned')

    def test_planned_meal_feeds_shopping_list(self):
        meal_id = self.create(servings=2).json()['id']
        self.assertEqual(Decimal(self.client.get('/api/shopping/').json()[0]['to_buy']), Decimal('200'))
        self.client.patch(f'/api/planned-meals/{meal_id}/', {'status': 'skipped'}, content_type='application/json')
        self.assertEqual(self.client.get('/api/shopping/').json(), [])

    def test_list_filters(self):
        today = timezone.localdate()
        self.create(planned_for=(today - timedelta(days=1)).isoformat())
        self.create(planned_for=today.isoformat(), status='proposed')
        self.create(planned_for=(today + timedelta(days=1)).isoformat())

        def dates(query):
            return [meal['planned_for'] for meal in self.client.get(f'/api/planned-meals/?{query}').json()]

        self.assertEqual(dates(f'start={today}'), [today.isoformat(), (today + timedelta(days=1)).isoformat()])
        self.assertEqual(dates(f'end={today}'), [(today - timedelta(days=1)).isoformat(), today.isoformat()])
        self.assertEqual(dates('status=proposed'), [today.isoformat()])
        self.assertEqual(self.client.get('/api/planned-meals/?start=nope').status_code, 400)

    def test_validation(self):
        self.assertEqual(self.client.post('/api/planned-meals/', {}, content_type='application/json').status_code, 400)
        self.assertEqual(self.create(servings=0).status_code, 400)
        self.assertEqual(self.create(status='eaten').status_code, 400)
        self.assertEqual(self.create(recipe_id=999999).status_code, 404)
        meal_id = self.create().json()['id']
        empty = self.client.patch(f'/api/planned-meals/{meal_id}/', {}, content_type='application/json')
        self.assertEqual(empty.status_code, 400)

    def test_other_users_and_private_recipes_are_hidden(self):
        other = get_user_model().objects.create_user(email='someone-else@example.com', password='testpassword123')
        foreign = PlannedMeal.objects.create(user=other, recipe=self.recipe, planned_for=timezone.localdate())
        self.assertEqual(self.client.get('/api/planned-meals/').json(), [])
        self.assertEqual(self.client.get(f'/api/planned-meals/{foreign.pk}/').status_code, 404)
        self.assertEqual(self.client.delete(f'/api/planned-meals/{foreign.pk}/').status_code, 404)
        private = Recipe.objects.create(name='Prywatny', owner=other)
        self.assertEqual(self.create(recipe_id=private.pk).status_code, 404)


class PlannedMealAuthTests(TestCase):
    def test_unauthenticated_returns_401(self):
        self.assertEqual(self.client.get('/api/planned-meals/').status_code, 401)
