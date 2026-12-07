import logging
import requests
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import Product
from .serializers import EanQuerySerializer, IngredientMatchSerializer, ProductSerializer
from .services import fetch_product_info, search_similar_ingredients, search_similar_products

logger = logging.getLogger(__name__)


@extend_schema(
    parameters=[
        OpenApiParameter(
            name="ean",
            type=OpenApiTypes.STR,
            location=OpenApiParameter.QUERY,
            required=True,
            description="EAN code (8-14 digits)",
        )
    ],
    responses={200: OpenApiTypes.OBJECT},
)
@api_view(["GET"])
@permission_classes([IsAuthenticated])
def lookup(request):
    serializer = EanQuerySerializer(data=request.query_params)
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    ean = serializer.validated_data["ean"]

    existing_product = Product.objects.select_related("ingredient").filter(ean=ean).first()
    if existing_product:
        return Response({
            "ean": ean,
            "source": "local_db",
            "upstream_data": {
                "product_name": existing_product.full_name,
                "product_name_pl": existing_product.full_name,
                "generic_name_pl": existing_product.ingredient.canonical_name,
                "generic_name": existing_product.ingredient.canonical_name,
                "brands": None,
            },
            "matches": [
                {
                    "id": existing_product.ingredient_id,
                    "data": existing_product.ingredient.canonical_name,
                }
            ],
            "product_matches": [ProductSerializer(existing_product).data],
            "ingredient_matches": [],
        })

    try:
        upstream_data = fetch_product_info(ean)
    except requests.RequestException as e:
        logger.error("Upstream OpenFoodFacts error: %s", e)
        return Response({"error": "External service unavailable"}, status=status.HTTP_502_BAD_GATEWAY)

    if not upstream_data:
        return Response({"error": "EAN not found in OpenFoodFacts"}, status=status.HTTP_404_NOT_FOUND)

    product_matches = search_similar_products(upstream_data)
    ingredient_matches = search_similar_ingredients(upstream_data)

    serialized_products = ProductSerializer(product_matches, many=True).data
    serialized_ingredients = IngredientMatchSerializer(ingredient_matches, many=True).data

    matches = []
    seen_names = set()
    for item in serialized_ingredients:
        name = item["ingredient_name"]
        if name not in seen_names:
            seen_names.add(name)
            matches.append({"id": item["ingredient_id"], "data": name})
    for item in serialized_products:
        name = item["ingredient_name"]
        if name not in seen_names:
            seen_names.add(name)
            matches.append({"id": item["ingredient_id"], "data": name})

    return Response({
        "ean": ean,
        "source": "upstream",
        "upstream_data": upstream_data,
        "matches": matches,
        "product_matches": serialized_products,
        "ingredient_matches": serialized_ingredients,
    })
