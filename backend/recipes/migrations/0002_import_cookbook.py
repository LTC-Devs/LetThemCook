import sys
from pathlib import Path

from django.db import migrations


def load(apps, schema_editor):
    if "test" not in sys.argv:  # tests make their own recipes
        from recipes.management.commands.import_cookbook import import_cookbook
        import_cookbook(Path(__file__).resolve().parents[1] / "data" / "cookbook.json", apps)


class Migration(migrations.Migration):
    dependencies = [("recipes", "0001_initial")]
    operations = [migrations.RunPython(load, migrations.RunPython.noop)]
