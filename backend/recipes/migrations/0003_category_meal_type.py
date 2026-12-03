from django.db import migrations, models

BREAKFAST = {
    "Kanapki", "Pasty do kanapek", "Przekąski z jaj",
    "Potrawy z jaj", "Potrawy z sera", "Zupy mleczne",
}
DINNER = {
    "Zupy na wywarach z mięsa, kości i warzyw", "Zupy owocowe",
    "Potrawy z mąki", "Potrawy z kasz",
    "Potrawy z warzyw gorące", "Potrawy z grzybów",
}
DINNER_CHAPTERS = {
    "Potrawy z ryb", "Potrawy mięsne", "Potrawy półmięsne",
    "Potrawy z drobiu, ptactwa dzikiego i dziczyzny",
}
DESSERT_CHAPTERS = {"Potrawy słodkie i desery", "Ciasta"}
NOT_DESSERT = {  # sauces, fillings and icings: parts of a dessert, not a dessert
    "Sosy do potraw słodkich", "Nadzienia do ciast i tortów", "Masy maślane",
    "Masy kaimakowe", "Masy z piany surowej lub zaparzanej i masy z bitej śmietanki lub śmietany",
    "Masy różne", "Lukry i syropy",
}


def tag(apps, schema_editor):
    Category = apps.get_model("recipes", "Category")
    for category in Category.objects.select_related("parent"):
        chapter = category.parent.name if category.parent else None
        if category.name in BREAKFAST:
            category.meal_type = "breakfast"
        elif category.name in DINNER or chapter in DINNER_CHAPTERS:
            category.meal_type = "dinner"
        elif chapter in DESSERT_CHAPTERS and category.name not in NOT_DESSERT:
            category.meal_type = "dessert"
        else:
            continue
        category.save(update_fields=["meal_type"])


class Migration(migrations.Migration):
    dependencies = [("recipes", "0002_import_cookbook")]
    operations = [
        migrations.AddField(
            model_name="category",
            name="meal_type",
            field=models.CharField(
                choices=[("breakfast", "Breakfast"), ("dinner", "Dinner"), ("dessert", "Dessert"), ("other", "Other")],
                default="other",
                max_length=20,
            ),
        ),
        migrations.RunPython(tag, migrations.RunPython.noop),
    ]
