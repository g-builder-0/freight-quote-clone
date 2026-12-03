"""Slice 8 case 12: quote requests that exist before the owner column get a legacy owner."""

from django.contrib.auth import get_user_model
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TransactionTestCase

BEFORE = [("quotes", "0007_tracking_events")]
AFTER = [("quotes", "0008_quote_request_owner")]


class LegacyOwnerMigrationTests(TransactionTestCase):
    def migrate(self, target):
        executor = MigrationExecutor(connection)
        executor.migrate(target)
        return executor.loader.project_state(target).apps

    def tearDown(self):
        # Leave the test database at the latest migration for whatever runs next.
        executor = MigrationExecutor(connection)
        executor.migrate(executor.loader.graph.leaf_nodes())

    def test_existing_requests_go_to_one_inactive_legacy_account(self):
        old = self.migrate(BEFORE)
        old_request = old.get_model("quotes", "QuoteRequest")
        fields = dict(
            origin_street="1 A St", origin_city="Allen", origin_state="TX",
            origin_postal_code="75002", origin_location_type="business_dock",
            destination_street="2 B St", destination_city="Dallas", destination_state="TX",
            destination_postal_code="75201", destination_location_type="business_dock",
            pickup_date="2026-11-30",
        )  # fmt: skip
        first = old_request.objects.create(**fields).pk
        second = old_request.objects.create(**fields).pk

        new = self.migrate(AFTER)
        new_request = new.get_model("quotes", "QuoteRequest")
        owners = {new_request.objects.get(pk=pk).owner_id for pk in (first, second)}
        self.assertEqual(len(owners), 1)
        legacy = get_user_model().objects.get(pk=owners.pop())
        self.assertEqual(legacy.username, "legacy@example.invalid")
        self.assertFalse(legacy.is_active)
        self.assertFalse(legacy.has_usable_password())
        self.assertEqual(new_request.objects.filter(owner__isnull=True).count(), 0)

    def test_with_no_existing_requests_no_legacy_account_is_made(self):
        self.migrate(BEFORE)
        self.migrate(AFTER)
        self.assertFalse(
            get_user_model().objects.filter(username="legacy@example.invalid").exists()
        )
