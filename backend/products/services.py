import os
import requests

from django.contrib.postgres.search import TrigramSimilarity, TrigramWordSimilarity
from django.db.models import F, Value

from recipes.models import Ingredient
from .models import Product

OFF_URL = "https://world.openfoodfacts.org/api/v3/product/{ean}.json"
OFF_USER_CONTACT = os.getenv("USER_CONTACT", "")
OFF_FIELDS = "product_name,product_name_pl,generic_name_pl,generic_name,brands"


def fetch_product_info(ean: str) -> dict | None:
    """Fetches product info from OpenFoodFacts."""
    user_agent = f"LetThemCook/0.1 ({OFF_USER_CONTACT})" if OFF_USER_CONTACT else "LetThemCook/0.1"
    resp = requests.get(
        OFF_URL.format(ean=ean),
        params={"fields": OFF_FIELDS},
        headers={"User-Agent": user_agent},
        timeout=10,
    )
    if resp.status_code == 404:
        return None
    resp.raise_for_status()
    data = resp.json()

    if data.get("status") not in ("success", "success_with_warnings") or not data.get("product"):
        return None

    product = data.get("product", {})
    return {
        "product_name": product.get("product_name"),
        "product_name_pl": product.get("product_name_pl"),
        "generic_name_pl": product.get("generic_name_pl"),
        "generic_name": product.get("generic_name"),
        "brands": product.get("brands"),
    }


def _extract_search_query(upstream_info: dict) -> str:
    if not upstream_info:
        return ""
    return (
        upstream_info.get("generic_name_pl")
        or upstream_info.get("product_name_pl")
        or upstream_info.get("product_name")
        or ""
    ).strip()


def search_similar_products(upstream_info: dict, limit: int = 5):
    """Seraches for similar products with pg_trgm by full_name."""
    query = _extract_search_query(upstream_info)
    if not query:
        return Product.objects.none()

    return (
        Product.objects.select_related("ingredient")
        .annotate(similarity=TrigramSimilarity("full_name", query))
        .filter(similarity__gt=0.3)
        .order_by("-similarity")[:limit]
    )

def search_similar_ingredients(upstream_info: dict, limit: int = 5):
    """Searches for similar ingredients in db with pg_trgm (word_similarity) by canonical_name."""
    query = _extract_search_query(upstream_info)
    if not query:
        return Ingredient.objects.none()

    return (
        Ingredient.objects.annotate(
            similarity=TrigramWordSimilarity(F("canonical_name"), Value(query))
        )
        .filter(similarity__gt=0.5)
        .order_by("-similarity")[:limit]
    )