from django.urls import path

from .api_views import ranked_recipes

urlpatterns = [
    path('', ranked_recipes, name='api_ranked_recipes'),
]
