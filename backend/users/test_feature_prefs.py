from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.authtoken.models import Token

from recipes.models import IngredientFeature
from users.models import UserFeaturePref


class UserFeaturePrefApiTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.user = get_user_model().objects.create_user(email='features@example.com', password='testpass')
        cls.token = Token.objects.create(user=cls.user)
        cls.lactose = IngredientFeature.objects.create(
            name="lactose",
            kind=IngredientFeature.Kind.ALLERGEN,
        )
        cls.vegan = IngredientFeature.objects.create(
            name="vegan",
            kind=IngredientFeature.Kind.DIET,
        )

    def setUp(self):
        self.client.defaults['HTTP_AUTHORIZATION'] = f'Token {self.token.key}'

    def test_features_catalogue_lists_available_features(self):
        response = self.client.get("/api/profile/features/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json(),
            [
                {"id": self.lactose.pk, "name": "lactose", "kind": "allergen"},
                {"id": self.vegan.pk, "name": "vegan", "kind": "diet"},
            ],
        )

    def test_create_update_and_delete_feature_pref(self):
        # Initially empty
        initial = self.client.get("/api/profile/feature-prefs/")
        self.assertEqual(initial.status_code, 200)
        self.assertEqual(initial.json(), [])

        # Create preference
        created = self.client.post(
            "/api/profile/feature-prefs/",
            data={"feature_id": self.lactose.pk, "level": "allergy"},
            content_type="application/json",
        )
        self.assertEqual(created.status_code, 201)
        self.assertEqual(
            created.json(),
            {
                "feature_id": self.lactose.pk,
                "feature_name": "lactose",
                "feature_kind": "allergen",
                "level": "allergy",
            },
        )

        # Update existing preference for the same feature (no duplicate rows)
        updated = self.client.post(
            "/api/profile/feature-prefs/",
            data={"feature_id": self.lactose.pk, "level": "dislike"},
            content_type="application/json",
        )
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.json()["level"], "dislike")
        self.assertEqual(UserFeaturePref.objects.filter(user=self.user).count(), 1)

        # List reflects updated value
        listed = self.client.get("/api/profile/feature-prefs/")
        self.assertEqual(listed.status_code, 200)
        self.assertEqual(len(listed.json()), 1)
        self.assertEqual(listed.json()[0]["level"], "dislike")

        # Delete preference
        deleted = self.client.delete(f"/api/profile/feature-prefs/{self.lactose.pk}/")
        self.assertEqual(deleted.status_code, 200)
        self.assertEqual(deleted.json(), {"removed": True})
        self.assertEqual(self.client.get("/api/profile/feature-prefs/").json(), [])
        self.assertEqual(self.client.delete(f"/api/profile/feature-prefs/{self.lactose.pk}/").status_code, 404)

    def test_invalid_inputs_return_400_or_404(self):
        bad_level = self.client.post(
            "/api/profile/feature-prefs/",
            data={"feature_id": self.vegan.pk, "level": "invalid_level"},
            content_type="application/json",
        )
        self.assertEqual(bad_level.status_code, 400)

        unknown_feature = self.client.post(
            "/api/profile/feature-prefs/",
            data={"feature_id": 999999, "level": "prefer"},
            content_type="application/json",
        )
        self.assertEqual(unknown_feature.status_code, 404)


class UserFeaturePrefAuthenticationTests(TestCase):
    def test_endpoints_require_authentication(self):
        self.assertEqual(self.client.get("/api/profile/features/").status_code, 401)
        self.assertEqual(self.client.get("/api/profile/feature-prefs/").status_code, 401)
        self.assertEqual(
            self.client.post(
                "/api/profile/feature-prefs/",
                data={"feature_id": 1, "level": "prefer"},
                content_type="application/json",
            ).status_code,
            401,
        )
        self.assertEqual(self.client.delete("/api/profile/feature-prefs/1/").status_code, 401)
