"""Slice 15 cases 1 to 9: the signed-in shipper's saved contacts (address book)."""

from django.contrib import admin
from django.db import IntegrityError, connection, transaction
from django.test.utils import CaptureQueriesContext

from quotes import contacts
from quotes.booking_service import book_quote
from quotes.models import Booking, SavedContact
from quotes.services import create_quotes
from quotes.tests.accounts_helpers import SignedInAPITestCase, make_user
from quotes.tests.quote_helpers import NOW, make_request
from quotes.tests.test_booking_api import AT_0930, MARCUS
from quotes.tests.test_openapi_schema import get_schema

URL = "/api/saved-contacts/"
SIGN_IN = {"detail": "Sign in to continue."}
DUPLICATE = "You already have a contact with this label."
GOOD = {
    "label": "Dallas warehouse",
    "name": "Dana Cole",
    "phone": "214-555-0101",
    "email": "dana@example.com",
}
ENTRY_FIELDS = {"id", "label", "name", "phone", "email", "created_at"}


def item(pk) -> str:
    return f"{URL}{pk}/"


def contact(data):
    result, errors = contacts.clean_contact(data)
    assert not errors, errors
    return result


class SavedContactTestCase(SignedInAPITestCase):
    def setUp(self):
        self.anne = make_user("anne@example.com")
        self.ben = make_user("ben@example.com")
        self.client.force_authenticate(self.anne)

    def save(self, owner=None, **fields) -> SavedContact:
        """One stored entry, made straight in the database (no API)."""
        values = {**GOOD, **fields}
        return SavedContact.objects.create(owner=owner or self.anne, **values)

    def post(self, **fields):
        return self.client.post(URL, {**GOOD, **fields}, format="json")


class Case1CreateTests(SavedContactTestCase):
    def test_a_good_entry_is_created_with_exactly_the_entry_fields(self):
        response = self.post()
        self.assertEqual(response.status_code, 201)
        body = response.json()
        self.assertEqual(set(body), ENTRY_FIELDS)
        for field in ("label", "name", "phone", "email"):
            self.assertEqual(body[field], GOOD[field])
        stored = SavedContact.objects.get(pk=body["id"])
        self.assertEqual(stored.owner, self.anne)

    def test_the_phone_is_stored_as_nnn_nnn_nnnn(self):
        response = self.post(phone="(214) 555-0102")
        self.assertEqual(response.json()["phone"], "214-555-0102")
        self.assertEqual(SavedContact.objects.get().phone, "214-555-0102")

    def test_each_missing_field_is_a_400_naming_it(self):
        messages = {
            "label": "Enter a label.",
            "name": "Enter a name.",
            "phone": "Enter a phone number.",
            "email": "Enter an email address.",
        }
        for field, message in messages.items():
            with self.subTest(field=field):
                body = {key: value for key, value in GOOD.items() if key != field}
                response = self.client.post(URL, body, format="json")
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.json(), {field: [message]})
        self.assertEqual(SavedContact.objects.count(), 0)

    def test_blank_and_spaces_only_count_as_missing(self):
        response = self.post(label="   ", name="", phone=" ", email="  ")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(set(response.json()), {"label", "name", "phone", "email"})

    def test_name_phone_and_email_are_checked_with_the_bookings_own_rules(self):
        bad = {"name": "x" * 101, "phone": "12345", "email": "not-an-email"}
        _, expected = contacts.clean_contact(bad)
        response = self.post(**bad)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json(), expected)

    def test_a_body_that_is_not_an_object_is_a_400(self):
        response = self.client.post(URL, [GOOD], format="json")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json(), {"non_field_errors": ["Send a JSON object."]})

    def test_values_that_are_not_text_are_missing_not_a_crash(self):
        response = self.post(name=5, phone=None, email=["a@b.co"], label={"x": 1})
        self.assertEqual(response.status_code, 400)
        self.assertEqual(set(response.json()), {"label", "name", "phone", "email"})

    def test_the_owner_in_the_body_is_ignored(self):
        response = self.post(owner=self.ben.pk)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(SavedContact.objects.get().owner, self.anne)


class Case2LabelTests(SavedContactTestCase):
    def test_the_label_is_trimmed(self):
        response = self.post(label="  Dallas warehouse  ")
        self.assertEqual(response.json()["label"], "Dallas warehouse")

    def test_sixty_characters_are_fine_and_sixty_one_are_not(self):
        self.assertEqual(self.post(label="a" * 60).status_code, 201)
        response = self.post(label="b" * 61)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json(), {"label": ["A label can be at most 60 characters."]})

    def test_a_label_twice_in_one_account_is_a_400_ignoring_case_and_spaces(self):
        self.assertEqual(self.post().status_code, 201)
        for label in ("Dallas warehouse", "dallas WAREHOUSE", "  DALLAS warehouse "):
            with self.subTest(label=label):
                response = self.post(label=label)
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.json(), {"label": [DUPLICATE]})
        self.assertEqual(SavedContact.objects.count(), 1)

    def test_a_label_that_only_contains_another_is_not_a_duplicate(self):
        self.save(label="Dallas warehouse")
        self.assertEqual(self.post(label="Dallas").status_code, 201)
        self.assertEqual(self.post(label="Dallas warehouse 2").status_code, 201)

    def test_percent_and_underscore_in_a_label_are_ordinary_characters(self):
        self.save(label="abc")
        self.save(label="50% off dock")
        self.assertEqual(self.post(label="a_c").status_code, 201)
        self.assertEqual(self.post(label="a%").status_code, 201)
        self.assertEqual(self.post(label="50% OFF dock").status_code, 400)

    def test_the_same_person_may_be_saved_under_a_different_label(self):
        self.assertEqual(self.post().status_code, 201)
        self.assertEqual(self.post(label="Fort Worth warehouse").status_code, 201)
        self.assertEqual(SavedContact.objects.filter(owner=self.anne).count(), 2)

    def test_two_accounts_may_use_the_same_label(self):
        self.save(owner=self.ben)
        self.assertEqual(self.post().status_code, 201)

    def test_a_change_to_a_label_another_entry_has_is_a_400(self):
        self.save(label="Acme")
        other = self.save(label="Atlanta dock")
        response = self.client.patch(item(other.pk), {"label": "acme"}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json(), {"label": [DUPLICATE]})

    def test_an_entry_may_keep_its_own_label_or_change_its_case(self):
        entry = self.save(label="Acme")
        same = self.client.put(item(entry.pk), {**GOOD, "label": "Acme"}, format="json")
        self.assertEqual(same.status_code, 200)
        recased = self.client.patch(item(entry.pk), {"label": "ACME"}, format="json")
        self.assertEqual(recased.status_code, 200)
        self.assertEqual(recased.json()["label"], "ACME")

    def test_the_database_also_refuses_a_repeat_label_ignoring_case(self):
        self.save(label="Acme")
        with self.assertRaises(IntegrityError), transaction.atomic():
            self.save(label="aCME")


class Case3CapTests(SavedContactTestCase):
    def fill(self, owner, count):
        SavedContact.objects.bulk_create(
            SavedContact(owner=owner, **{**GOOD, "label": f"Place {n:02d}"}) for n in range(count)
        )

    def test_the_fiftieth_is_fine_and_the_fifty_first_is_a_400(self):
        self.fill(self.anne, 49)
        self.assertEqual(self.post(label="Fiftieth").status_code, 201)
        response = self.post(label="Fifty-first")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json(), {"non_field_errors": ["You can save up to 50 contacts."]})
        self.assertEqual(SavedContact.objects.filter(owner=self.anne).count(), 50)

    def test_deleting_one_lets_another_be_created(self):
        self.fill(self.anne, 50)
        victim = SavedContact.objects.filter(owner=self.anne).first()
        self.assertEqual(self.client.delete(item(victim.pk)).status_code, 204)
        self.assertEqual(self.post(label="New place").status_code, 201)

    def test_another_accounts_entries_do_not_count(self):
        self.fill(self.ben, 50)
        self.assertEqual(self.post().status_code, 201)

    def test_changing_an_entry_at_the_cap_is_still_allowed(self):
        self.fill(self.anne, 50)
        entry = SavedContact.objects.filter(owner=self.anne).first()
        response = self.client.patch(item(entry.pk), {"name": "New Name"}, format="json")
        self.assertEqual(response.status_code, 200)


class Case4ListTests(SavedContactTestCase):
    def test_the_list_is_plain_and_alphabetical_by_label_ignoring_case(self):
        for label in ("bravo", "Alpha", "charlie", "Delta"):
            self.save(label=label)
        response = self.client.get(URL)
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertIsInstance(body, list)
        self.assertEqual([row["label"] for row in body], ["Alpha", "bravo", "charlie", "Delta"])
        self.assertTrue(all(set(row) == ENTRY_FIELDS for row in body))

    def test_the_list_holds_only_the_signed_in_accounts_entries(self):
        mine = self.save(label="Mine")
        self.save(owner=self.ben, label="Bens")
        response = self.client.get(URL)
        self.assertEqual([row["id"] for row in response.json()], [mine.pk])
        self.client.force_authenticate(self.ben)
        self.assertEqual([row["label"] for row in self.client.get(URL).json()], ["Bens"])

    def test_an_account_with_none_gets_an_empty_list(self):
        self.assertEqual(self.client.get(URL).json(), [])

    def test_fifty_entries_come_back_in_one_unpaged_answer(self):
        SavedContact.objects.bulk_create(
            SavedContact(owner=self.anne, **{**GOOD, "label": f"Place {n:02d}"}) for n in range(50)
        )
        self.assertEqual(len(self.client.get(URL).json()), 50)


class Case5ChangeAndAccessTests(SavedContactTestCase):
    def test_put_replaces_every_field(self):
        entry = self.save()
        new = {
            "label": "Fort Worth dock",
            "name": "Dee Cole",
            "phone": "(817) 555-0177",
            "email": "dee@example.com",
        }
        response = self.client.put(item(entry.pk), new, format="json")
        self.assertEqual(response.status_code, 200)
        entry.refresh_from_db()
        self.assertEqual(
            (entry.label, entry.name, entry.phone, entry.email),
            ("Fort Worth dock", "Dee Cole", "817-555-0177", "dee@example.com"),
        )

    def test_put_needs_every_field_and_patch_only_the_ones_sent(self):
        entry = self.save()
        put = self.client.put(item(entry.pk), {"label": "Only a label"}, format="json")
        self.assertEqual(put.status_code, 400)
        self.assertEqual(set(put.json()), {"name", "phone", "email"})
        patch = self.client.patch(item(entry.pk), {"phone": "214-555-0199"}, format="json")
        self.assertEqual(patch.status_code, 200)
        entry.refresh_from_db()
        self.assertEqual(
            (entry.phone, entry.name, entry.label),
            ("214-555-0199", "Dana Cole", "Dallas warehouse"),
        )

    def test_a_change_is_checked_with_the_same_rules(self):
        entry = self.save()
        response = self.client.patch(item(entry.pk), {"email": "nope"}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json(), {"email": ["Enter a valid email address."]})
        entry.refresh_from_db()
        self.assertEqual(entry.email, "dana@example.com")

    def test_one_entry_can_be_read(self):
        entry = self.save()
        response = self.client.get(item(entry.pk))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["label"], "Dallas warehouse")

    def test_another_accounts_entry_is_404_for_read_change_and_delete(self):
        theirs = self.save(owner=self.ben, label="Bens")
        calls = [
            self.client.get(item(theirs.pk)),
            self.client.put(item(theirs.pk), GOOD, format="json"),
            self.client.patch(item(theirs.pk), {"name": "Hacked"}, format="json"),
            self.client.delete(item(theirs.pk)),
        ]
        for response in calls:
            self.assertEqual(response.status_code, 404)
        theirs.refresh_from_db()
        self.assertEqual((theirs.name, theirs.label), ("Dana Cole", "Bens"))

    def test_an_unknown_id_is_404(self):
        self.assertEqual(self.client.get(item(99999)).status_code, 404)

    def test_signed_out_is_401_everywhere(self):
        entry = self.save()
        self.client.force_authenticate(None)
        calls = [
            self.client.get(URL),
            self.client.post(URL, GOOD, format="json"),
            self.client.get(item(entry.pk)),
            self.client.put(item(entry.pk), GOOD, format="json"),
            self.client.patch(item(entry.pk), {"name": "x"}, format="json"),
            self.client.delete(item(entry.pk)),
        ]
        for response in calls:
            self.assertEqual(response.status_code, 401)
            self.assertEqual(response.json(), SIGN_IN)
        self.assertEqual(SavedContact.objects.count(), 1)

    def test_the_collection_does_not_allow_put_or_delete(self):
        self.assertEqual(self.client.put(URL, GOOD, format="json").status_code, 405)
        self.assertEqual(self.client.delete(URL).status_code, 405)


class Case6DeleteTests(SavedContactTestCase):
    def test_delete_is_204_and_removes_the_row(self):
        entry = self.save()
        self.assertEqual(self.client.delete(item(entry.pk)).status_code, 204)
        self.assertFalse(SavedContact.objects.filter(pk=entry.pk).exists())
        self.assertEqual(self.client.delete(item(entry.pk)).status_code, 404)

    def test_delete_leaves_other_entries_alone(self):
        keep = self.save(label="Keep")
        gone = self.save(label="Gone")
        self.client.delete(item(gone.pk))
        self.assertEqual(list(SavedContact.objects.all()), [keep])


class Case7BookingKeepsItsOwnCopyTests(SavedContactTestCase):
    def book_with(self, entry):
        request = make_request(owner=self.anne)
        quote = create_quotes(request, NOW)[1]
        shipper = contact({"name": entry.name, "phone": entry.phone, "email": entry.email})
        return book_quote(quote, shipper, contact(MARCUS), "", AT_0930)

    def test_changing_or_deleting_an_entry_never_changes_a_past_booking(self):
        entry = self.save()
        booking = self.book_with(entry)
        before = (booking.shipper_name, booking.shipper_phone, booking.shipper_email)
        before_bol = Booking.objects.get(pk=booking.pk).bill_of_lading

        self.client.patch(
            item(entry.pk), {"phone": "214-555-0199", "name": "Changed"}, format="json"
        )
        stored = Booking.objects.get(pk=booking.pk)
        self.assertEqual((stored.shipper_name, stored.shipper_phone, stored.shipper_email), before)
        api = self.client.get(f"/api/bookings/{booking.pk}/").json()
        self.assertEqual(api["shipper_contact"]["phone"], "214-555-0101")

        self.client.delete(item(entry.pk))
        stored = Booking.objects.get(pk=booking.pk)
        self.assertEqual((stored.shipper_name, stored.shipper_phone, stored.shipper_email), before)
        self.assertEqual(stored.bill_of_lading, before_bol)

    def test_nothing_in_the_database_links_a_booking_to_a_saved_contact(self):
        # D-052: no foreign key either way, so an edit cannot reach a booking.
        self.assertEqual(SavedContact._meta.related_objects, ())
        related = {f.related_model for f in SavedContact._meta.get_fields() if f.is_relation}
        self.assertNotIn(Booking, related)
        booking_relations = [f for f in Booking._meta.get_fields() if f.is_relation]
        self.assertNotIn(SavedContact, {f.related_model for f in booking_relations})


class Case8QueryCountTests(SavedContactTestCase):
    def count_queries(self, call):
        with CaptureQueriesContext(connection) as queries:
            self.assertEqual(call().status_code, 200)
        return len(queries)

    def test_the_list_needs_the_same_queries_for_1_and_for_30_entries(self):
        self.save(label="Only")
        one = self.count_queries(lambda: self.client.get(URL))
        SavedContact.objects.bulk_create(
            SavedContact(owner=self.anne, **{**GOOD, "label": f"Place {n:02d}"}) for n in range(29)
        )
        many = self.count_queries(lambda: self.client.get(URL))
        self.assertEqual(one, many)
        self.assertLessEqual(many, 2)


class Case9SchemaAndAdminTests(SavedContactTestCase):
    def test_the_endpoints_are_described_with_their_answers(self):
        schema = get_schema(self)
        collection = schema["paths"]["/api/saved-contacts/"]
        entry = schema["paths"]["/api/saved-contacts/{id}/"]
        self.assertEqual(set(collection), {"get", "post"})
        self.assertEqual({"get", "put", "patch", "delete"} - set(entry), set())
        self.assertIn("400", collection["post"]["responses"])
        self.assertIn("401", collection["post"]["responses"])
        self.assertIn("201", collection["post"]["responses"])
        for method in ("get", "put", "patch", "delete"):
            self.assertIn("404", entry[method]["responses"], method)
            self.assertIn("401", entry[method]["responses"], method)
        for method in ("put", "patch"):
            self.assertIn("400", entry[method]["responses"], method)
        self.assertIn("204", entry["delete"]["responses"])

    def test_the_list_answer_is_an_array_not_a_page(self):
        schema = get_schema(self)
        ok = schema["paths"]["/api/saved-contacts/"]["get"]["responses"]["200"]
        body = ok["content"]["application/json"]["schema"]
        self.assertEqual(body["type"], "array")
        self.assertNotIn("count", body.get("properties", {}))

    def test_the_model_is_not_in_the_django_admin(self):
        self.assertFalse(admin.site.is_registered(SavedContact))
