"""Read-only, explainable recipe recommendations for authenticated LTC users."""
from collections import defaultdict
from datetime import timedelta
from decimal import Decimal

from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from pantry.models import PantryItem
from recipes.models import Recipe
from users.models import UserFeaturePref, UserSettings
from .scoring import score_recipe


def _quantified_requirements(recipe, available):
    """Use max of a range; optional/unquantified lines do not affect the score.

    For alternative ingredient groups (e.g. margarine OR butter), choose the
    option best covered by pantry stock; don't require both alternatives.
    """
    required = defaultdict(lambda: Decimal(0))
    alternatives = defaultdict(list)
    unquantified = 0
    for item in recipe.items.all():
        if item.is_optional:
            continue
        quantity = item.amount_max if item.amount_max is not None else item.amount
        if quantity is None:
            unquantified += 1
            continue
        if quantity <= 0:
            continue
        if item.alternative_group:
            alternatives[item.alternative_group].append((item.ingredient_id, quantity, item.pk))
        else:
            required[item.ingredient_id] += quantity
    for choices in alternatives.values():
        ingredient_id, quantity, _ = max(
            choices,
            key=lambda row: (
                min(Decimal(1), available.get(row[0], Decimal(0)) / row[1]),
                -row[2],
            ),
        )
        required[ingredient_id] += quantity
    return dict(required), unquantified


@extend_schema(
    parameters=[
        OpenApiParameter("count", OpenApiTypes.INT, required=False, description="Liczba rekomendacji (1-10, domyślnie 3)"),
        OpenApiParameter("include", OpenApiTypes.STR, required=False, description="ID przepisów do oceny (maksymalnie 10)"),
        OpenApiParameter("exclude", OpenApiTypes.STR, required=False, description="Lista ID przepisów do pominięcia oddzielona przecinkami"),
    ],
    responses={200: OpenApiTypes.OBJECT},
)
@api_view(['GET'])
@permission_classes([IsAuthenticated])
def ranked_recipes(request):
    """GET /api/recommendations/?count=3&exclude=1,2,3

    Score is derived live from stock in PostgreSQL, not a stored / ML model.
    Uses the authenticated user, as do the shopping and pantry APIs.
    """
    user = request.user
    try:
        count = int(request.query_params.get('count', '3'))
    except (ValueError, TypeError):
        count = 3
    count = min(10, max(1, count))
    excluded = {
        int(token) for token in request.query_params.get('exclude', '').split(',')[:30]
        if token.isdecimal()
    }

    now = timezone.now()
    soon_cutoff = now + timedelta(hours=48)
    available = defaultdict(lambda: Decimal(0))
    expiring = defaultdict(lambda: Decimal(0))
    batches = (PantryItem.objects.filter(
        user=user, status=PantryItem.Status.AVAILABLE, amount__gt=0
    ).select_related('product__ingredient'))
    for batch in batches:
        if batch.expires_at is not None and batch.expires_at <= now:
            continue
        ingredient_id = batch.product.ingredient_id
        available[ingredient_id] += batch.amount
        if batch.expires_at is not None and batch.expires_at <= soon_cutoff:
            expiring[ingredient_id] += batch.amount

    # Hard exclusion happens BEFORE scoring: no score or expiry bonus can
    # bring back a recipe containing a blocked ingredient, even if it is
    # optional, an alternative, or has no measurable quantity.
    user_settings = UserSettings.objects.filter(user=user).first()
    blocked_ids = list(user_settings.blocked_ingredients.values_list("pk", flat=True)) if user_settings else []

    # Profile's existing category preferences are stored against IngredientFeature.
    # Allergy/avoid exclude the whole recipe; like/dislike only change its rank.
    feature_prefs = dict(UserFeaturePref.objects.filter(user=user)
                         .values_list('feature_id', 'level'))
    strict_features = [feature_id for feature_id, level in feature_prefs.items()
                       if level in (UserFeaturePref.Level.ALLERGY, UserFeaturePref.Level.AVOID)]

    # Keep every ingredient in the exclusion check, even optional or alternative ones.
    cookbook = (Recipe.objects.filter(owner__isnull=True, category__meal_type='dinner')
                .exclude(id__in=excluded)
                .exclude(items__ingredient_id__in=blocked_ids)
                .exclude(items__ingredient__features__id__in=strict_features)
                .select_related('category')
                .prefetch_related('items__ingredient__features'))
    if 'include' in request.query_params:
        included = {int(token) for token in request.query_params['include'].split(',')[:10]
                    if token.isdecimal()}
        cookbook = cookbook.filter(pk__in=included)
    results = []
    for recipe in cookbook:
        required, ignored_count = _quantified_requirements(recipe, available)
        if not required:
            continue
        score = score_recipe(required, available, expiring)
        items = list(recipe.items.all())
        recipe_features = {
            feature.pk for item in items for feature in item.ingredient.features.all()
        }
        preference_points = sum(
            5 if feature_prefs[feature_id] == UserFeaturePref.Level.PREFER else -5
            for feature_id in recipe_features & feature_prefs.keys()
            if feature_prefs[feature_id] in (UserFeaturePref.Level.PREFER, UserFeaturePref.Level.DISLIKE)
        )
        final_score = round(min(100, max(0, score.total + preference_points)), 1)
        results.append({
            'id': recipe.pk,
            'name': recipe.name,
            'base_servings': recipe.base_servings,
            'category': recipe.category.name if recipe.category_id else None,
            'ingredients': list(dict.fromkeys(
                item.ingredient.canonical_name for item in items
            )),
            'score': final_score,
            'score_breakdown': {
                'availability': score.coverage,
                'few_missing': score.few_missing,
                'expiry': score.expiring,
                'preferences': round(final_score - score.total, 1),
            },
            'missing_ingredients_count': score.missing_count,
            'scored_ingredients_count': score.ingredient_count,
            'unquantified_ingredients_count': ignored_count,
        })

    results.sort(key=lambda item: (-item['score'], item['missing_ingredients_count'], item['id']))
    return Response({'results': results[:count], 'scoring': {
        'availability_max': 60, 'few_missing_max': 25, 'expiry_max': 15,
        'expiry_window_hours': 48,
        'has_pantry_stock': bool(available),
    }})
