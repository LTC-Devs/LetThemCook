from django.urls import path

from .api_views import (
    user_profile,
    ingredient_features_list,
    user_feature_pref_detail,
    user_feature_prefs,
)

urlpatterns = [
    path("", user_profile, name="api_user_profile"),
    path("features/", ingredient_features_list, name="api_ingredient_features"),
    path("feature-prefs/", user_feature_prefs, name="api_user_feature_prefs"),
    path("feature-prefs/<int:feature_id>/", user_feature_pref_detail, name="api_user_feature_pref_detail"),
]
