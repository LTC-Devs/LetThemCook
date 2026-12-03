from django.urls import path

from . import planned_meal_api

urlpatterns = [
    path('', planned_meal_api.planned_meal_list_create, name='planned_meal_list_create'),
    path('<int:meal_id>/', planned_meal_api.planned_meal_detail, name='planned_meal_detail'),
]
