"""Planned meal CRUD for the local single-user LTC demo."""
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from recipes.models import Recipe
from users.models import UserSettings
from .models import PlannedMeal


class PlannedMealWriteSerializer(serializers.Serializer):
    recipe_id = serializers.IntegerField(min_value=1, required=False)
    servings = serializers.IntegerField(min_value=1, max_value=99, required=False)
    planned_for = serializers.DateField(required=False)
    status = serializers.ChoiceField(choices=PlannedMeal.Status.choices, required=False)


class PlannedMealFilterSerializer(serializers.Serializer):
    start = serializers.DateField(required=False)
    end = serializers.DateField(required=False)
    status = serializers.ChoiceField(choices=PlannedMeal.Status.choices, required=False)


class PlannedMealResponseSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    recipe_id = serializers.IntegerField()
    recipe_name = serializers.CharField()
    servings = serializers.IntegerField()
    planned_for = serializers.DateField()
    status = serializers.ChoiceField(choices=PlannedMeal.Status.choices)
    proposed_at = serializers.DateTimeField()


def serialize_meal(meal):
    return {
        'id': meal.pk,
        'recipe_id': meal.recipe_id,
        'recipe_name': meal.recipe.name,
        'servings': meal.servings,
        'planned_for': meal.planned_for.isoformat(),
        'status': meal.status,
        'proposed_at': meal.proposed_at.isoformat(),
    }


def cookbook_recipe(recipe_id):
    return get_object_or_404(Recipe.objects.filter(owner__isnull=True), pk=recipe_id)


@extend_schema(
    methods=['GET'],
    parameters=[
        OpenApiParameter('start', OpenApiTypes.DATE, required=False, description='Od dnia (włącznie)'),
        OpenApiParameter('end', OpenApiTypes.DATE, required=False, description='Do dnia (włącznie)'),
        OpenApiParameter('status', OpenApiTypes.STR, required=False, enum=PlannedMeal.Status.values),
    ],
    responses=PlannedMealResponseSerializer(many=True),
)
@extend_schema(methods=['POST'], request=PlannedMealWriteSerializer, responses={201: PlannedMealResponseSerializer})
@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def planned_meal_list_create(request):
    user = request.user
    if request.method == 'GET':
        filters = PlannedMealFilterSerializer(data=request.query_params)
        filters.is_valid(raise_exception=True)
        params = filters.validated_data
        meals = PlannedMeal.objects.filter(user=user).select_related('recipe')
        if 'start' in params:
            meals = meals.filter(planned_for__gte=params['start'])
        if 'end' in params:
            meals = meals.filter(planned_for__lte=params['end'])
        if 'status' in params:
            meals = meals.filter(status=params['status'])
        return Response([serialize_meal(meal) for meal in meals.order_by('planned_for', 'pk')])

    serializer = PlannedMealWriteSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    values = serializer.validated_data
    if 'recipe_id' not in values:
        raise serializers.ValidationError({'recipe_id': 'Wybierz przepis.'})
    if 'servings' not in values:
        user_settings = UserSettings.objects.filter(user=user).first()
        values['servings'] = user_settings.default_servings if user_settings else 1
    meal = PlannedMeal.objects.create(
        user=user,
        recipe=cookbook_recipe(values['recipe_id']),
        servings=values['servings'],
        planned_for=values.get('planned_for', timezone.localdate()),
        status=values.get('status', PlannedMeal.Status.PLANNED),
    )
    return Response(serialize_meal(meal), status=status.HTTP_201_CREATED)


@extend_schema(methods=['GET'], responses=PlannedMealResponseSerializer)
@extend_schema(methods=['PATCH'], request=PlannedMealWriteSerializer, responses=PlannedMealResponseSerializer)
@extend_schema(methods=['DELETE'], responses={204: None})
@api_view(['GET', 'PATCH', 'DELETE'])
@permission_classes([IsAuthenticated])
def planned_meal_detail(request, meal_id):
    meal = get_object_or_404(
        PlannedMeal.objects.select_related('recipe'), pk=meal_id, user=request.user,
    )
    if request.method == 'GET':
        return Response(serialize_meal(meal))
    if request.method == 'DELETE':
        meal.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    serializer = PlannedMealWriteSerializer(data=request.data, partial=True)
    serializer.is_valid(raise_exception=True)
    values = serializer.validated_data
    if not values:
        raise serializers.ValidationError({'detail': 'Nie podano zmian.'})
    if 'recipe_id' in values:
        meal.recipe = cookbook_recipe(values['recipe_id'])
    for field in ('servings', 'planned_for', 'status'):
        if field in values:
            setattr(meal, field, values[field])
    meal.save()
    return Response(serialize_meal(meal))
