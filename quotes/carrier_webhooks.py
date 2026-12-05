"""Signing and checking carrier updates (Slice 10).

A carrier proves who it is by signing each update with a secret only it and we know. The
signature is the hex HMAC-SHA256, made with that secret, of the text `<timestamp>.<raw body>`.
Signing the timestamp together with the body means a captured request cannot be sent again later
(the endpoint refuses old timestamps) and the timestamp cannot be swapped for a fresh one.

This module holds no Django code, so the settings file, the endpoint, the tests and the
`simulate_carrier_update` command all use the same few lines.
"""

import hashlib
import hmac


def parse_secrets(text: str) -> dict[str, str]:
    """Read `mid=secret1,fast=secret2` into {"mid": "secret1", "fast": "secret2"}.

    Blank entries, entries without `=`, and entries with an empty code or secret are ignored. The
    secret is everything after the first `=`, so it may contain `=` itself.
    """
    secrets = {}
    for entry in text.split(","):
        code, separator, secret = entry.partition("=")
        code, secret = code.strip(), secret.strip()
        if separator and code and secret:
            secrets[code] = secret
    return secrets


def sign(secret: str, timestamp: int | str, body: bytes) -> str:
    """The signature a carrier sends: hex HMAC-SHA256 of `<timestamp>.<body>`."""
    message = str(timestamp).encode() + b"." + body
    return hmac.new(secret.encode(), message, hashlib.sha256).hexdigest()


def verify(secret: str, timestamp: str, body: bytes, signature: str) -> bool:
    """True when `signature` is the right one for this secret, timestamp text and body."""
    if not timestamp.isascii() or not timestamp.isdigit() or not signature:
        return False
    return hmac.compare_digest(sign(secret, timestamp, body), signature)


def signed_headers(carrier: str, secret: str, body: bytes, timestamp: int) -> dict[str, str]:
    """The three headers a carrier sends with an update."""
    return {
        "X-Carrier": carrier,
        "X-Timestamp": str(timestamp),
        "X-Signature": sign(secret, timestamp, body),
    }
