"""Slice 10 cases 13 and 15: the signing helper and the way secrets are read from settings."""

import hashlib
import hmac

from django.test import SimpleTestCase

from quotes.carrier_webhooks import parse_secrets, sign, signed_headers, verify


class SigningTests(SimpleTestCase):
    def test_case_15_a_known_secret_timestamp_and_body_give_a_known_signature(self):
        # Carriers can check their own code against this example.
        signature = sign("s3cret", 1790000000, b'{"a":1}')
        self.assertEqual(
            signature, "b3e592eceaf8e8b6c5101a58c2678f5ff4e74c21bed3a56a3130ecc5c7f6ed82"
        )

    def test_the_signature_is_the_hmac_of_timestamp_dot_body(self):
        expected = hmac.new(b"k", b"1790000000.hello", hashlib.sha256).hexdigest()
        self.assertEqual(sign("k", 1790000000, b"hello"), expected)

    def test_verify_accepts_the_right_signature_and_nothing_else(self):
        good = sign("k", 5, b"body")
        self.assertTrue(verify("k", "5", b"body", good))
        self.assertFalse(verify("k", "5", b"body", good.upper() + "0"))
        self.assertFalse(verify("k", "6", b"body", good))
        self.assertFalse(verify("k", "5", b"bodY", good))
        self.assertFalse(verify("other", "5", b"body", good))
        self.assertFalse(verify("k", "5", b"body", ""))
        self.assertFalse(verify("k", "not-a-number", b"body", good))
        self.assertFalse(verify("k", "", b"body", good))

    def test_signed_headers_carry_the_carrier_the_time_and_the_signature(self):
        headers = signed_headers("mid", "k", b"body", 1790000000)
        self.assertEqual(headers["X-Carrier"], "mid")
        self.assertEqual(headers["X-Timestamp"], "1790000000")
        self.assertEqual(headers["X-Signature"], sign("k", 1790000000, b"body"))


class SecretsParsingTests(SimpleTestCase):
    def test_case_13_code_equals_secret_pairs(self):
        self.assertEqual(parse_secrets("mid=a1,fast=b2"), {"mid": "a1", "fast": "b2"})

    def test_blanks_and_entries_without_an_equals_sign_are_ignored(self):
        self.assertEqual(parse_secrets(" mid = a1 , , junk, =x, fast="), {"mid": "a1"})

    def test_a_secret_may_contain_equals_signs(self):
        self.assertEqual(parse_secrets("mid=abc==def"), {"mid": "abc==def"})

    def test_empty_text_means_no_secrets(self):
        self.assertEqual(parse_secrets(""), {})
