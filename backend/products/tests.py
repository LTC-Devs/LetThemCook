from unittest.mock import patch
import requests
from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from recipes.models import BaseUnit, Ingredient
from .models import Product


class LookupTests(APITestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            email="test@example.com",
            password="testpass",
        )
        self.client.force_authenticate(user=self.user)
        self.milk_ingredient = Ingredient.objects.create(
            canonical_name="Mleko",
            base_unit=BaseUnit.MILLILITER,
        )
        self.sweet_ingredient = Ingredient.objects.create(
            canonical_name="Słodycze",
            base_unit=BaseUnit.GRAM,
        )
        self.butter_ingredient = Ingredient.objects.create(
            canonical_name="Masło",
            base_unit=BaseUnit.GRAM,
        )
        self.ham_ingredient = Ingredient.objects.create(
            canonical_name="szynka",
            base_unit=BaseUnit.GRAM,
        )
        self.egg_ingredient = Ingredient.objects.create(
            canonical_name="jajo",
            base_unit=BaseUnit.PIECE,
        )
        self.egg_white_ingredient = Ingredient.objects.create(
            canonical_name="białko jaja",
            base_unit=BaseUnit.PIECE
        )

        self.milk_product = Product.objects.create(
            ingredient=self.milk_ingredient,
            ean="5900820000001",
            full_name="Mleko 1L",
            package_amount="1L",
            normalised_amount=1000.0,
        )
        self.milk_drink = Product.objects.create(
            ingredient=self.milk_ingredient,
            ean="5900820000002",
            full_name="Napój mleczny",
            package_amount="500ml",
            normalised_amount=500.0,
        )
        self.ptasie_mleczko = Product.objects.create(
            ingredient=self.sweet_ingredient,
            ean="5900820000003",
            full_name="Ptasie Mleczko",
            package_amount="360g",
            normalised_amount=360.0,
        )

    def test_invalid_ean(self):
        """Invalid ean EAN format -> 400 bad request"""
        for invalid_ean in ["abc", "123", "123456789012345"]:
            with self.subTest(ean=invalid_ean):
                r = self.client.get("/api/products/lookup/", {"ean": invalid_ean})
                self.assertEqual(r.status_code, 400)
                self.assertIn("ean", r.json())

    @patch("products.views.fetch_product_info")
    def test_local_db_match(self, mock_fetch):
        """If ean exists in the db return this product"""
        r = self.client.get("/api/products/lookup/", {"ean": "5900820000001"})
        self.assertEqual(r.status_code, 200)
        data = r.json()
        self.assertEqual(data["source"], "local_db")
        self.assertEqual(data["ingredient_matches"], [])
        self.assertEqual(len(data["product_matches"]), 1)

        match = data["product_matches"][0]
        self.assertEqual(match["product_id"], self.milk_product.id)
        self.assertEqual(match["product_name"], "Mleko 1L")
        self.assertEqual(match["ingredient_id"], self.milk_ingredient.id)
        self.assertEqual(match["ingredient_name"], "Mleko")
        self.assertEqual(match["unit"], "ml")
        mock_fetch.assert_not_called()

    @patch("products.views.fetch_product_info")
    def test_upstream_match_and_similarity_search(self, mock_fetch):
        """For new EAN fetch OFF and return two lists: product_matches and ingredient_matches."""
        mock_fetch.return_value = {
            "product_name": "Mleko WYPASIONE 1L",
            "generic_name_pl": "Mleko",
        }
        r = self.client.get("/api/products/lookup/", {"ean": "3017620422003"})
        self.assertEqual(r.status_code, 200)
        data = r.json()
        self.assertEqual(data["source"], "upstream")
        self.assertIn("upstream_data", data)

        product_names = [m["product_name"] for m in data["product_matches"]]
        self.assertIn("Mleko 1L", product_names)

        ingredient_names = [m["ingredient_name"] for m in data["ingredient_matches"]]
        self.assertIn("Mleko", ingredient_names)
        self.assertEqual(data["ingredient_matches"][0]["ingredient_id"], self.milk_ingredient.id)
        self.assertEqual(data["ingredient_matches"][0]["unit"], "ml")

    @patch("products.views.fetch_product_info")
    def test_upstream_matches_ingredient_even_without_products(self, mock_fetch):
        """When no products for given ingredient, return it in `ingredient_matches`"""
        mock_fetch.return_value = {
            "product_name": "Masło Extra",
            "generic_name_pl": "Masło",
        }
        r = self.client.get("/api/products/lookup/", {"ean": "5900820099999"})
        self.assertEqual(r.status_code, 200)
        data = r.json()
        self.assertEqual(data["product_matches"], [])
        self.assertEqual(len(data["ingredient_matches"]), 1)
        self.assertEqual(data["ingredient_matches"][0]["ingredient_id"], self.butter_ingredient.id)
        self.assertEqual(data["ingredient_matches"][0]["ingredient_name"], "Masło")
        self.assertEqual(data["ingredient_matches"][0]["unit"], "g")

    @patch("products.views.fetch_product_info", return_value=None)
    def test_not_found_upstream(self, _):
        """Not found in OFF -> 404."""
        r = self.client.get("/api/products/lookup/", {"ean": "12345678"})
        self.assertEqual(r.status_code, 404)
        self.assertIn("error", r.json())

    @patch("products.views.fetch_product_info", side_effect=requests.RequestException("Timeout"))
    def test_upstream_service_error(self, _):
        """OFF network error -> 502 Bad Gateway."""
        r = self.client.get("/api/products/lookup/", {"ean": "12345678"})
        self.assertEqual(r.status_code, 502)
        self.assertIn("error", r.json())

    @patch("products.views.fetch_product_info")
    def test_ham_products_map_to_szynka_ingredient(self, mock_fetch):
        """All real-world ham product names should match the 'szynka' ingredient."""
        ham_samples = [
            ("5900567015613", "Szynka wieprzowa – LE & CO Ing. Jiri Lenc s.r.o. – 100 g"),
            ("5900196004026", "Szynka delikatesowa z kurcząt – Drobimex – 100 g"),
            ("20481131", "Szynka Konserwowa – Kraina Wędlin – 200 g"),
            ("5900331610204", "Szynka Drobiowa Gotowana – Duda"),
        ]
        for barcode, product_name in ham_samples:
            with self.subTest(barcode=barcode, product_name=product_name):
                mock_fetch.return_value = {"product_name": product_name}
                r = self.client.get("/api/products/lookup/", {"ean": barcode})
                self.assertEqual(r.status_code, 200)
                ingredient_names = [m["ingredient_name"] for m in r.json()["ingredient_matches"]]
                self.assertEqual("szynka", ingredient_names[0])
    
    @patch("products.views.fetch_product_info")
    def test_egg_products_map_to_jajo_ingredient(self, mock_fetch):
        """All real-world egg product names should match the 'jajo' ingredient."""
        egg_samples = [
            ("5900567015613", "Jajka M z Sokołowa – Oldar Group (dawniej Ferma Oldar Aleksandra Dębska) – 10 szt."),
            ("5900567015613", "Jaja Z Chowu Na Wolnym Wybiegu M – Złota Nioska – 10x53g"),
            ("5900567015613", "Jajka M – Kubiaczyk – 10 szt."),
        ]
        for barcode, product_name in egg_samples:
            with self.subTest(barcode=barcode, product_name=product_name):
                mock_fetch.return_value = {"product_name": product_name}
                r = self.client.get("/api/products/lookup/", {"ean": barcode})
                self.assertEqual(r.status_code, 200)
                ingredient_names = [m["ingredient_name"] for m in r.json()["ingredient_matches"]]
                self.assertEqual("jajo", ingredient_names[0])

    def test_unauthenticated_returns_401(self):
        """Unauthenticated requests should be rejected with 401."""
        self.client.force_authenticate(user=None)
        r = self.client.get("/api/products/lookup/", {"ean": "5900820000001"})
        self.assertEqual(r.status_code, 401)
