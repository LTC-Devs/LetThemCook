# Generated for LTC ingredient exclusion preferences.
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("users", "0001_initial"),
        ("recipes", "0001_initial"),
    ]

    operations = [
        migrations.AddField(
            model_name="usersettings",
            name="measurement_system",
            field=models.CharField(
                choices=[("metric", "Metric"), ("imperial", "Imperial")],
                default="metric", max_length=10,
            ),
        ),
        migrations.AddField(
            model_name="usersettings",
            name="blocked_ingredients",
            field=models.ManyToManyField(
                blank=True, related_name="blocked_by_user_settings", to="recipes.ingredient"
            ),
        ),
    ]
