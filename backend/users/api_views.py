from django.db import transaction
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from recipes.models import Ingredient, IngredientFeature
from .models import UserFeaturePref, UserSettings

MEASUREMENT_CHOICES = UserSettings._meta.get_field("measurement_system").choices


class BlockedIngredientSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()


class ProfileSerializer(serializers.Serializer):
    household_size = serializers.IntegerField(min_value=1, max_value=99)
    measurement_system = serializers.ChoiceField(choices=MEASUREMENT_CHOICES)
    blocked_ingredient_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1),
        required=False,
        default=list,
    )

    def validate_blocked_ingredient_ids(self, value):
        unique_ids = list(dict.fromkeys(value))
        existing = set(
            Ingredient.objects.filter(pk__in=unique_ids).values_list("pk", flat=True)
        )
        missing = [pk for pk in unique_ids if pk not in existing]
        if missing:
            raise serializers.ValidationError(f"Unknown ingredient IDs: {missing}")
        return unique_ids


class ProfileResponseSerializer(serializers.Serializer):
    household_size = serializers.IntegerField()
    measurement_system = serializers.ChoiceField(choices=MEASUREMENT_CHOICES)
    blocked_ingredients = BlockedIngredientSerializer(many=True)


def as_json(settings):
    return {
        "household_size": settings.default_servings,
        "measurement_system": settings.measurement_system,
        "blocked_ingredients": [
            {"id": ing.pk, "name": ing.canonical_name}
            for ing in settings.blocked_ingredients.order_by("canonical_name")
        ],
    }


@extend_schema(methods=["GET"], responses=ProfileResponseSerializer)
@extend_schema(methods=["PUT"], request=ProfileSerializer, responses=ProfileResponseSerializer)
@api_view(["GET", "PUT"])
@permission_classes([IsAuthenticated])
def user_profile(request):
    user = request.user
    if request.method == "GET":
        settings, _ = UserSettings.objects.get_or_create(user=user)
        return Response(as_json(settings))

    serializer = ProfileSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    validated = serializer.validated_data
    with transaction.atomic():
        settings, _ = UserSettings.objects.get_or_create(user=user)
        settings.default_servings = validated["household_size"]
        settings.measurement_system = validated["measurement_system"]
        settings.save(update_fields=["default_servings", "measurement_system"])
        settings.blocked_ingredients.set(validated["blocked_ingredient_ids"])
    return Response(as_json(settings))


class IngredientFeatureSerializer(serializers.ModelSerializer):
    class Meta:
        model = IngredientFeature
        fields = ["id", "name", "kind"]


class UserFeaturePrefWriteSerializer(serializers.Serializer):
    feature_id = serializers.IntegerField(min_value=1)
    level = serializers.ChoiceField(choices=UserFeaturePref.Level.choices)


class UserFeaturePrefResponseSerializer(serializers.Serializer):
    feature_id = serializers.IntegerField(source="feature.id")
    feature_name = serializers.CharField(source="feature.name")
    feature_kind = serializers.CharField(source="feature.kind")
    level = serializers.ChoiceField(choices=UserFeaturePref.Level.choices)


@extend_schema(responses=IngredientFeatureSerializer(many=True))
@api_view(["GET"])
@permission_classes([IsAuthenticated])
def ingredient_features_list(request):
    features = IngredientFeature.objects.order_by("kind", "name")
    return Response(IngredientFeatureSerializer(features, many=True).data)


@extend_schema(methods=["GET"], responses=UserFeaturePrefResponseSerializer(many=True))
@extend_schema(
    methods=["POST"],
    request=UserFeaturePrefWriteSerializer,
    responses={200: UserFeaturePrefResponseSerializer, 201: UserFeaturePrefResponseSerializer},
)
@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def user_feature_prefs(request):
    user = request.user
    if request.method == "GET":
        prefs = (
            UserFeaturePref.objects.filter(user=user)
            .select_related("feature")
            .order_by("feature__kind", "feature__name")
        )
        return Response(UserFeaturePrefResponseSerializer(prefs, many=True).data)

    serializer = UserFeaturePrefWriteSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    feature = get_object_or_404(IngredientFeature, pk=serializer.validated_data["feature_id"])
    pref, created = UserFeaturePref.objects.update_or_create(
        user=user,
        feature=feature,
        defaults={"level": serializer.validated_data["level"]},
    )
    response_status = status.HTTP_201_CREATED if created else status.HTTP_200_OK
    return Response(UserFeaturePrefResponseSerializer(pref).data, status=response_status)


@extend_schema(
    methods=["DELETE"],
    responses={200: inline_serializer(name="FeaturePrefDeleteResponse", fields={"removed": serializers.BooleanField()})},
)
@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def user_feature_pref_detail(request, feature_id):
    user = request.user
    pref = get_object_or_404(UserFeaturePref, user=user, feature_id=feature_id)
    pref.delete()
    return Response({"removed": True})