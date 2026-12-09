"""Slice 8 cases 1 to 5 and 11: create an account, sign in, sign out, who am I, and CSRF."""

from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from quotes.tests.accounts_helpers import GOOD_PASSWORD, CacheClearingAPITestCase, make_user

REGISTER = "/api/auth/register/"
LOGIN = "/api/auth/login/"
LOGOUT = "/api/auth/logout/"
ME = "/api/auth/me/"
WRONG = "The email or password is not right."
SIGN_IN = "Sign in to continue."


def users():
    return get_user_model().objects


class RegisterTests(CacheClearingAPITestCase):
    def register(self, email="anne@example.com", password=GOOD_PASSWORD):
        return self.client.post(REGISTER, {"email": email, "password": password}, format="json")

    def test_case_1_creates_the_account_and_signs_in(self):
        response = self.register()
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.json(), {"email": "anne@example.com"})
        self.assertEqual(self.client.get(ME).json(), {"email": "anne@example.com"})

    def test_case_1_the_email_is_stored_in_lower_case(self):
        self.register(email="Anne@Example.COM")
        user = users().get()
        self.assertEqual((user.username, user.email), ("anne@example.com", "anne@example.com"))

    def test_case_1_the_password_is_stored_hashed(self):
        self.register()
        user = users().get()
        self.assertNotEqual(user.password, GOOD_PASSWORD)
        self.assertTrue(user.check_password(GOOD_PASSWORD))

    def test_case_1_the_account_is_not_staff(self):
        self.register()
        user = users().get()
        self.assertFalse(user.is_staff or user.is_superuser)

    def test_case_2_a_missing_email_or_password_is_refused(self):
        for body, field in (
            ({"password": GOOD_PASSWORD}, "email"),
            ({"email": "a@b.co"}, "password"),
        ):
            response = self.client.post(REGISTER, body, format="json")
            self.assertEqual(response.status_code, 400)
            self.assertIn(field, response.json())
        self.assertEqual(users().count(), 0)

    def test_case_2_a_badly_formed_email_is_refused(self):
        response = self.register(email="not-an-email")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["email"], ["Enter a valid email address."])

    def test_example_9_passwords_that_break_the_rules_are_refused_in_plain_language(self):
        cases = {
            "short1!": "This password is too short. It must contain at least 8 characters.",
            "password": "This password is too common.",
            "83920174": "This password is entirely numeric.",
        }
        for password, message in cases.items():
            response = self.register(password=password)
            self.assertEqual(response.status_code, 400, password)
            self.assertIn(message, response.json()["password"], password)
        self.assertEqual(users().count(), 0)

    def test_case_2_a_password_like_the_email_is_refused(self):
        response = self.register(email="annewilliams@example.com", password="annewilliams")
        self.assertEqual(response.status_code, 400)
        self.assertIn("password", response.json())

    def test_example_8_a_duplicate_email_is_refused_in_any_capitalisation(self):
        make_user("anne@example.com")
        response = self.register(email="ANNE@example.com")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["email"], ["An account with this email already exists."])
        self.assertEqual(users().count(), 1)

    def test_case_2_the_legacy_account_cannot_be_registered_again(self):
        response = self.register(email="legacy@example.invalid")
        self.assertEqual(response.status_code, 400)

    def test_case_2_a_body_that_is_not_an_object_is_refused(self):
        response = self.client.post(REGISTER, ["x"], format="json")
        self.assertEqual(response.status_code, 400)


class LoginTests(CacheClearingAPITestCase):
    def setUp(self):
        make_user("anne@example.com")

    def login(self, email="anne@example.com", password=GOOD_PASSWORD):
        return self.client.post(LOGIN, {"email": email, "password": password}, format="json")

    def test_case_3_the_right_password_signs_in(self):
        response = self.login()
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.json(), {"email": "anne@example.com"})
        self.assertEqual(self.client.get(ME).status_code, 200)

    def test_case_3_the_email_is_matched_without_regard_to_capitals(self):
        self.assertEqual(self.login(email="ANNE@Example.com").status_code, 200)

    def test_example_7_a_wrong_password_and_an_unknown_email_give_the_same_message(self):
        wrong_password = self.login(password="wrong-password-1")
        unknown_email = self.login(email="nobody@example.com")
        self.assertEqual(wrong_password.status_code, 400)
        self.assertEqual(unknown_email.status_code, 400)
        self.assertEqual(wrong_password.json(), {"detail": WRONG})
        self.assertEqual(unknown_email.json(), {"detail": WRONG})
        self.assertEqual(self.client.get(ME).status_code, 401)

    def test_case_3_missing_fields_give_the_same_message(self):
        response = self.client.post(LOGIN, {}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json(), {"detail": WRONG})

    def test_case_3_an_inactive_account_cannot_sign_in(self):
        user = make_user("gone@example.com")
        user.is_active = False
        user.save()
        self.assertEqual(self.login(email="gone@example.com").status_code, 400)


class LogoutAndMeTests(CacheClearingAPITestCase):
    def test_case_5_me_is_401_when_signed_out(self):
        response = self.client.get(ME)
        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.json(), {"detail": SIGN_IN})

    def test_case_5_me_returns_the_email_when_signed_in(self):
        self.client.force_authenticate(make_user("anne@example.com"))
        self.assertEqual(self.client.get(ME).json(), {"email": "anne@example.com"})

    def test_example_6_and_case_4_logout_ends_the_session(self):
        make_user("anne@example.com")
        self.client.post(
            LOGIN, {"email": "anne@example.com", "password": GOOD_PASSWORD}, format="json"
        )
        self.assertEqual(self.client.get(ME).status_code, 200)
        response = self.client.post(LOGOUT)
        self.assertEqual(response.status_code, 204)
        self.assertEqual(self.client.get(ME).status_code, 401)

    def test_case_4_logout_when_not_signed_in_is_not_an_error(self):
        self.assertEqual(self.client.post(LOGOUT).status_code, 204)


class CsrfTests(CacheClearingAPITestCase):
    """The test client skips the CSRF check unless asked, so these ask."""

    def setUp(self):
        self.client = APIClient(enforce_csrf_checks=True)
        make_user("anne@example.com")

    def token(self):
        self.client.get(ME)
        return self.client.cookies["csrftoken"].value

    def test_case_11_me_sets_the_csrf_cookie_even_when_it_answers_401(self):
        response = self.client.get(ME)
        self.assertEqual(response.status_code, 401)
        self.assertIn("csrftoken", response.cookies)

    def test_case_11_login_register_and_logout_need_the_token(self):
        body = {"email": "anne@example.com", "password": GOOD_PASSWORD}
        for url in (LOGIN, REGISTER, LOGOUT):
            self.assertEqual(self.client.post(url, body, format="json").status_code, 403, url)

    def test_case_11_login_works_with_the_token_and_a_signed_in_post_needs_it_too(self):
        body = {"email": "anne@example.com", "password": GOOD_PASSWORD}
        token = self.token()
        response = self.client.post(LOGIN, body, format="json", headers={"X-CSRFToken": token})
        self.assertEqual(response.status_code, 200, response.content)
        # Signing in changes the token; the old one no longer works on a signed-in request.
        fresh = self.client.cookies["csrftoken"].value
        shipment = {}
        without = self.client.post("/api/quote-requests/", shipment, format="json")
        self.assertEqual(without.status_code, 403)
        with_token = self.client.post(
            "/api/quote-requests/", shipment, format="json", headers={"X-CSRFToken": fresh}
        )
        self.assertEqual(with_token.status_code, 400)  # past the CSRF check, then a bad body
