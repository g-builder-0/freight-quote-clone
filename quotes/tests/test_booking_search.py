"""Slice 14 cases 1 to 13: search and pickup-date filters on the shipper's list of bookings.

The carriers are the simulated ones in the tariff fixture ("Cheap and slow", "Mid", "Fast and
pricey"); the spec's worked examples use made-up names, so the same shapes are built here.
"""

from datetime import date, timedelta

from django.db import connection
from django.test.utils import CaptureQueriesContext

from quotes.booking_service import book_quote
from quotes.models import BookingStatus
from quotes.services import create_quotes
from quotes.tests.accounts_helpers import SignedInAPITestCase, make_user
from quotes.tests.quote_helpers import NOW, make_request
from quotes.tests.test_booking_api import AT_0930, DANA, MARCUS
from quotes.tests.test_booking_list import contact
from quotes.tests.test_openapi_schema import get_schema

URL = "/api/bookings/"


def book(owner, carrier="mid", minutes=0, origin="Dallas", destination="Chicago", pickup=None):
    """One booking for `owner` with the named carrier, route and pickup day."""
    request = make_request(
        owner=owner,
        origin_city=origin,
        destination_city=destination,
        pickup_date=pickup or date(2026, 11, 30),
    )
    quote = next(q for q in create_quotes(request, NOW) if q.carrier_code == carrier)
    return book_quote(
        quote, contact(DANA), contact(MARCUS), "", AT_0930 + timedelta(minutes=minutes)
    )


class SearchTestCase(SignedInAPITestCase):
    def setUp(self):
        self.anne = make_user("anne@example.com")
        self.ben = make_user("ben@example.com")
        self.client.force_authenticate(self.anne)
        # The spec's worked example: three bookings for Anne, one for Ben.
        self.one = book(self.anne, "cheap", 0, "Dallas", "Chicago", date(2026, 12, 10))
        self.two = book(self.anne, "mid", 1, "Dallas", "Atlanta", date(2026, 12, 21))
        self.three = book(self.anne, "mid", 2, "Austin", "Chicago", date(2027, 1, 5))
        self.bens = book(self.ben, "cheap", 3, "Dallas", "Chicago", date(2026, 12, 10))

    def get(self, **params):
        return self.client.get(URL, params)

    def ids(self, **params):
        response = self.get(**params)
        self.assertEqual(response.status_code, 200, response.content)
        return [row["id"] for row in response.json()["results"]]


class SearchTextTests(SearchTestCase):
    def test_case_1_a_city_at_either_end_matches_ignoring_case(self):
        self.assertEqual(self.ids(search="dallas"), [self.two.pk, self.one.pk])
        self.assertEqual(self.ids(search="CHICAGO"), [self.three.pk, self.one.pk])
        self.assertEqual(self.ids(search="atl"), [self.two.pk])  # part of a name

    def test_case_1_a_search_never_shows_another_shippers_booking(self):
        self.assertNotIn(self.bens.pk, self.ids(search="dallas"))
        self.client.force_authenticate(self.ben)
        self.assertEqual(self.ids(search="dallas"), [self.bens.pk])

    def test_case_2_the_carrier_name_matches_ignoring_case(self):
        self.assertEqual(self.ids(search="cheap"), [self.one.pk])
        self.assertEqual(self.ids(search="MID"), [self.three.pk, self.two.pk])
        self.assertEqual(self.ids(search="slow"), [self.one.pk])  # part of a name

    def test_case_3_the_booking_number_matches_in_all_three_spellings(self):
        for spelling in (
            self.two.booking_number,
            self.two.booking_number.lower(),
            str(self.two.pk),
        ):
            with self.subTest(spelling=spelling):
                self.assertEqual(self.ids(search=spelling), [self.two.pk])

    def test_case_3_a_number_with_no_booking_matches_nothing(self):
        for text in ("BK-999999", "00", "0", "99999999999999999999999999999999999999"):
            with self.subTest(text=text):
                self.assertEqual(self.ids(search=text), [])

    def test_case_3_digits_never_match_a_zip_code(self):
        # Every request here is Allen's 75002 / Dallas's 75201 pair; neither is a booking number.
        self.assertEqual(self.ids(search="75201"), [])
        self.assertEqual(self.ids(search="75002"), [])

    def test_case_3_another_shippers_booking_number_matches_nothing(self):
        self.assertEqual(self.ids(search=self.bens.booking_number), [])

    def test_case_4_every_word_must_match_and_words_may_match_different_fields(self):
        self.assertEqual(self.ids(search="dallas chicago"), [self.one.pk])
        self.assertEqual(self.ids(search="chicago mid"), [self.three.pk])
        self.assertEqual(self.ids(search="chicago dallas cheap"), [self.one.pk])
        self.assertEqual(self.ids(search="dallas austin"), [])

    def test_case_4_extra_spaces_between_words_do_not_matter(self):
        self.assertEqual(self.ids(search="  dallas \t  chicago  "), [self.one.pk])

    def test_case_5_percent_and_underscore_are_plain_characters(self):
        for text in ("%", "_", "d%s", "d_llas", "100%"):
            with self.subTest(text=text):
                self.assertEqual(self.ids(search=text), [])

    def test_case_5_a_backslash_is_a_plain_character_too(self):
        self.assertEqual(self.ids(search="\\"), [])

    def test_case_5_a_blank_search_is_no_search(self):
        everything = self.ids()
        self.assertEqual(len(everything), 3)
        for text in ("", " ", "   \t "):
            with self.subTest(text=repr(text)):
                self.assertEqual(self.ids(search=text), everything)

    def test_case_6_more_than_100_characters_is_400_on_search(self):
        response = self.get(search="a" * 101)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(list(response.json()), ["search"])
        self.assertIn("100", response.json()["search"][0])

    def test_case_6_exactly_100_characters_is_fine(self):
        self.assertEqual(self.ids(search="a" * 100), [])

    def test_case_6_the_limit_counts_the_trimmed_text(self):
        self.assertEqual(self.ids(search="  " + "a" * 100 + "  "), [])

    def test_case_6_more_than_5_words_is_400_on_search(self):
        response = self.get(search="a b c d e f")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(list(response.json()), ["search"])
        self.assertIn("5", response.json()["search"][0])

    def test_case_6_exactly_5_words_is_fine(self):
        self.assertEqual(self.ids(search="a b c d e"), [])

    def test_case_6_a_search_given_twice_uses_the_last_one(self):
        response = self.client.get(URL + "?search=austin&search=dallas")
        self.assertEqual(
            [row["id"] for row in response.json()["results"]], [self.two.pk, self.one.pk]
        )


class PickupRangeTests(SearchTestCase):
    def test_case_7_both_ends_are_included(self):
        self.assertEqual(
            self.ids(pickup_from="2026-12-10", pickup_to="2026-12-21"), [self.two.pk, self.one.pk]
        )

    def test_case_7_just_inside_and_just_outside_the_range(self):
        self.assertEqual(self.ids(pickup_from="2026-12-11", pickup_to="2026-12-20"), [])
        self.assertEqual(self.ids(pickup_from="2026-12-10", pickup_to="2026-12-10"), [self.one.pk])
        self.assertEqual(self.ids(pickup_from="2026-12-21", pickup_to="2026-12-21"), [self.two.pk])

    def test_case_7_either_end_alone_works(self):
        self.assertEqual(self.ids(pickup_from="2026-12-11"), [self.three.pk, self.two.pk])
        self.assertEqual(self.ids(pickup_to="2026-12-20"), [self.one.pk])

    def test_case_7_an_empty_end_is_left_out(self):
        self.assertEqual(len(self.ids(pickup_from="", pickup_to="")), 3)

    def test_case_8_a_date_that_is_not_real_is_400_naming_that_field(self):
        for field in ("pickup_from", "pickup_to"):
            for text in (
                "2026-02-30",
                "2026-13-01",
                "tomorrow",
                "2026-1-5",
                "20261210",
                "12/10/2026",
            ):
                with self.subTest(field=field, text=text):
                    response = self.get(**{field: text})
                    self.assertEqual(response.status_code, 400)
                    self.assertEqual(list(response.json()), [field])
                    self.assertIn("YYYY-MM-DD", response.json()[field][0])

    def test_case_8_digits_from_other_alphabets_are_not_dates(self):
        response = self.get(pickup_from="٢٠٢٦-١٢-١٠")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(list(response.json()), ["pickup_from"])

    def test_case_8_from_after_to_is_400(self):
        response = self.get(pickup_from="2026-12-21", pickup_to="2026-12-10")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(list(response.json()), ["pickup_from"])
        self.assertIn("pickup_to", response.json()["pickup_from"][0])

    def test_case_8_the_same_day_for_both_is_not_backwards(self):
        self.assertEqual(self.ids(pickup_from="2026-12-10", pickup_to="2026-12-10"), [self.one.pk])


class ErrorOrderTests(SearchTestCase):
    def test_case_9_the_first_error_wins_in_the_documented_order(self):
        everything_wrong = {
            "status": "lost",
            "search": "a b c d e f",
            "pickup_from": "nope",
            "pickup_to": "nope",
        }
        order = ["status", "search", "pickup_from", "pickup_to"]
        for position, field in enumerate(order):
            params = {key: everything_wrong[key] for key in order[position:]}
            with self.subTest(first=field):
                response = self.get(**params)
                self.assertEqual(response.status_code, 400)
                self.assertEqual(list(response.json()), [field])

    def test_case_9_a_bad_range_is_reported_after_the_single_field_errors(self):
        response = self.get(pickup_from="2026-12-21", pickup_to="2026-12-10", search="a b c d e f")
        self.assertEqual(list(response.json()), ["search"])

    def test_case_9_an_error_beats_a_page_past_the_end(self):
        self.assertEqual(self.get(page=9, search="a b c d e f").status_code, 400)


class CombinedFilterTests(SearchTestCase):
    def test_case_10_search_dates_and_status_combine(self):
        self.one.mark_status(BookingStatus.DELIVERED)
        self.assertEqual(self.ids(search="dallas", status="delivered"), [self.one.pk])
        self.assertEqual(self.ids(search="dallas", status="booked"), [self.two.pk])
        self.assertEqual(self.ids(search="dallas", pickup_from="2026-12-15"), [self.two.pk])
        self.assertEqual(
            self.ids(
                search="chicago",
                status="delivered",
                pickup_from="2026-12-01",
                pickup_to="2026-12-31",
            ),
            [self.one.pk],
        )
        self.assertEqual(self.ids(search="atlanta", status="delivered"), [])

    def test_case_10_a_search_with_no_matches_is_200_with_count_0(self):
        body = self.get(search="nowhere").json()
        self.assertEqual((body["count"], body["results"]), (0, []))
        self.assertIsNone(body["next"])

    def test_case_10_a_page_past_the_end_is_still_404(self):
        self.assertEqual(self.get(search="dallas", page=2).status_code, 404)

    def test_case_10_the_next_and_previous_links_carry_the_filters(self):
        for minute in range(23):
            book(self.anne, "mid", 10 + minute, "Plano", "Reno", date(2026, 12, 1))
        first = self.get(search="plano reno", pickup_from="2026-12-01", status="booked").json()
        self.assertEqual(first["count"], 23)
        self.assertEqual(len(first["results"]), 20)
        for part in ("search=plano+reno", "pickup_from=2026-12-01", "status=booked", "page=2"):
            self.assertIn(part, first["next"])
        second = self.client.get(first["next"]).json()
        self.assertEqual(len(second["results"]), 3)
        self.assertIn("search=plano+reno", second["previous"])

    def test_case_10_newest_booked_first_is_kept(self):
        self.assertEqual(self.ids(search="chicago"), [self.three.pk, self.one.pk])


class IsolationAndCostTests(SearchTestCase):
    def test_case_11_only_my_bookings_whatever_the_filters(self):
        for params in (
            {"search": "dallas"},
            {"search": "cheap"},
            {"search": self.bens.booking_number},
            {"search": str(self.bens.pk)},
            {"pickup_from": "2026-12-10", "pickup_to": "2026-12-10"},
            {"search": "dallas", "status": "booked", "pickup_from": "2026-01-01"},
        ):
            with self.subTest(params=params):
                self.assertNotIn(self.bens.pk, self.ids(**params))

    def test_case_11_signed_out_is_401_even_with_filters(self):
        self.client.force_authenticate(None)
        for params in ({"search": "dallas"}, {"pickup_from": "bad"}, {"search": "a b c d e f"}):
            with self.subTest(params=params):
                response = self.get(**params)
                self.assertEqual(response.status_code, 401)
                self.assertEqual(response.json(), {"detail": "Sign in to continue."})

    def test_case_12_the_query_count_is_the_same_for_one_booking_and_thirty(self):
        params = {"search": "dallas chicago", "pickup_from": "2026-01-01", "status": "booked"}
        solo = make_user("solo@example.com")
        book(solo, "mid", 0, "Dallas", "Chicago")
        self.client.force_authenticate(solo)
        with CaptureQueriesContext(connection) as one:
            self.get(**params)
        for minute in range(1, 30):
            book(solo, "mid", minute, "Dallas", "Chicago")
        with CaptureQueriesContext(connection) as thirty:
            body = self.get(**params).json()
        self.assertEqual(body["count"], 30)
        self.assertEqual(len(thirty), len(one))

    def test_case_12_the_query_count_does_not_depend_on_the_filters_used(self):
        with CaptureQueriesContext(connection) as plain:
            self.get()
        with CaptureQueriesContext(connection) as filtered:
            self.get(
                search="dallas chicago cheap", pickup_from="2026-01-01", pickup_to="2027-12-31"
            )
        self.assertEqual(len(filtered), len(plain))

    def test_the_filters_belong_to_the_list_alone(self):
        """One booking and its documents ignore the list's filter parameters, even bad ones."""
        wrong = "?status=lost&search=a+b+c+d+e+f&pickup_from=nope"
        for suffix in ("", "bill-of-lading/", "labels/", "events/"):
            with self.subTest(suffix=suffix):
                response = self.client.get(f"{URL}{self.one.pk}/{suffix}{wrong}")
                self.assertEqual(response.status_code, 200, response.content)

    def test_odd_text_never_causes_a_server_error(self):
        for text in ("\x00", "a\x00b", "'; DROP TABLE x; --", "é", "😀", "\n"):
            with self.subTest(text=repr(text)):
                self.assertLess(self.get(search=text).status_code, 500)


class SearchSchemaTests(SearchTestCase):
    def parameters(self):
        schema = get_schema(self)
        listed = schema["paths"][URL]["get"]
        return {p["name"]: p for p in listed["parameters"]}, listed["responses"]

    def test_case_13_the_list_describes_search_and_the_two_pickup_dates(self):
        parameters, _ = self.parameters()
        for name in ("search", "pickup_from", "pickup_to", "status", "page"):
            self.assertIn(name, parameters)
            self.assertEqual(parameters[name]["in"], "query")
            self.assertFalse(parameters[name].get("required", False), name)
        self.assertEqual(parameters["search"]["schema"]["type"], "string")
        for name in ("pickup_from", "pickup_to"):
            self.assertEqual(parameters[name]["schema"], {"type": "string", "format": "date"})

    def test_case_13_the_descriptions_state_the_rules(self):
        parameters, _ = self.parameters()
        search = parameters["search"]["description"]
        for fact in ("5 words", "100 characters", "BK-000012", "city", "carrier"):
            self.assertIn(fact, search)
        self.assertIn("YYYY-MM-DD", parameters["pickup_from"]["description"])
        self.assertIn("YYYY-MM-DD", parameters["pickup_to"]["description"])

    def test_case_13_the_list_still_lists_the_400_and_the_401(self):
        _, responses = self.parameters()
        self.assertIn("400", responses)
        self.assertIn("401", responses)
