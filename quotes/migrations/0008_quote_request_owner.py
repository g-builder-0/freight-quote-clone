"""Slice 8: every quote request has an owner.

The column is added empty, the requests that already exist are given to one inactive "legacy"
account (it has no usable password, so nobody can sign in as it), and then the column is made
required. With no existing requests no account is made.
"""

import django.db.models.deletion
from django.conf import settings
from django.contrib.auth.hashers import make_password
from django.db import migrations, models

LEGACY_EMAIL = "legacy@example.invalid"


def give_existing_requests_to_a_legacy_account(apps, schema_editor):
    QuoteRequest = apps.get_model("quotes", "QuoteRequest")
    waiting = QuoteRequest.objects.filter(owner__isnull=True)
    if not waiting.exists():
        return
    User = apps.get_model(*settings.AUTH_USER_MODEL.split("."))
    legacy, _ = User.objects.get_or_create(
        username=LEGACY_EMAIL,
        defaults={"email": LEGACY_EMAIL, "is_active": False, "password": make_password(None)},
    )
    waiting.update(owner=legacy)


class Migration(migrations.Migration):
    dependencies = [
        ("quotes", "0007_tracking_events"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.AddField(
            model_name="quoterequest",
            name="owner",
            field=models.ForeignKey(
                null=True,
                on_delete=django.db.models.deletion.PROTECT,
                related_name="quote_requests",
                to=settings.AUTH_USER_MODEL,
            ),
        ),
        migrations.RunPython(give_existing_requests_to_a_legacy_account, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="quoterequest",
            name="owner",
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.PROTECT,
                related_name="quote_requests",
                to=settings.AUTH_USER_MODEL,
            ),
        ),
    ]
