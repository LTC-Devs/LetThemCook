from rest_framework import serializers

from recipes.models import Ingredient
from .models import Product


class ProductSerializer(serializers.ModelSerializer):
    product_id = serializers.IntegerField(source="id", read_only=True)
    product_name = serializers.CharField(source="full_name", read_only=True)
    ingredient_id = serializers.IntegerField(source="ingredient.id", read_only=True)
    ingredient_name = serializers.CharField(source="ingredient.canonical_name", read_only=True)
    unit = serializers.CharField(source="ingredient.base_unit", read_only=True)

    class Meta:
        model = Product
        fields = [
            "product_id",
            "ean",
            "product_name",
            "package_amount",
            "normalised_amount",
            "ingredient_id",
            "ingredient_name",
            "unit",
        ]


class IngredientMatchSerializer(serializers.ModelSerializer):
    ingredient_id = serializers.IntegerField(source="id", read_only=True)
    ingredient_name = serializers.CharField(source="canonical_name", read_only=True)
    unit = serializers.CharField(source="base_unit", read_only=True)

    class Meta:
        model = Ingredient
        fields = [
            "ingredient_id",
            "ingredient_name",
            "unit",
        ]


class EanQuerySerializer(serializers.Serializer):
    """Walidacja parametru ?ean= w query stringu"""
    ean = serializers.RegexField(
        regex=r"^\d{8,14}$",
        error_messages={"invalid": "EAN must consist of 8-14 digits."},
    )
