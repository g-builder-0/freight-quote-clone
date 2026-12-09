# Slice 19: Faster back-end tests

Status: Done (2026-12-09). Commit da46e0c; its CI run (48388403377) passed both jobs, the back-end job in 30 s (it was 4 m 57 s). Chosen by Graham ("faster back-end tests") from the agent's menu after Slice 18.

## Goal
The back-end suite takes about 13 minutes on Graham's machine (769 tests, 769 seconds on 2026-12-09) and about 5 minutes on GitHub. Almost all of that is password hashing in the test setup, not the code under test. Make the suite much faster without changing the application or what the tests check.

## What was measured (2026-12-09, Graham's machine)
- One password hash or check with the project's settings: 0.77 s (`pbkdf2_sha256`, 1,200,000 rounds, Django's default; the project sets no hasher of its own).
- `python manage.py test --durations 40`: the 40 slowest tests are 2.3 to 6.1 s each, all in the sign-in, registration and isolation tests. The sign-in limit tests create a shipper (one hash) and then make several real login attempts (one check each).
- The other roughly 730 tests average about 0.85 s. 21 test files build a signed-in shipper in setup (`SignedInAPITestCase`, `make_user`), which hashes the password for every test.
- No test reads a hash, its prefix or a hasher name.

## In scope
- A test runner, named in `TEST_RUNNER`, that switches the password hasher to a fast one for the test run only (D-089).
- Guard tests so production keeps Django's default hasher, and end-to-end tests that run the real hasher through the real API (D-090, D-092).
- README: how the tests are made fast and what that does not cover.
- Measuring the suite again and reporting the numbers.

## Out of scope
- Any change to the application, its settings for real use, or what any test asserts.
- Parallel test runs (`--parallel`), a test database change, or splitting the suite.
- The front-end tests (they take about 30 s).
- A test that asserts the suite's run time (it would fail on a slow machine for no real reason) (D-091).

## Rules
- `settings.py` does not set `PASSWORD_HASHERS`; real use gets Django's default list (PBKDF2 first).
- `python manage.py test` uses the fast hasher on its own, with no flag, on Graham's machine and on GitHub.
- Passwords made during a test run are still real hashes of the real password: logging in with the right password works and the wrong one does not.
- A few tests hash and check passwords with Django's default list, through the real endpoints, to keep the real hasher exercised (D-092).

## Worked examples
Drafted by the agent; Graham to confirm or change.

1. `python manage.py test` on 2026-12-09 before this slice: 769 tests, 769 s.
2. After this slice the same command runs the same 769 tests plus the new ones, and every one passes, in far less time. The new time is measured and written in the plan, not promised here.
3. In a Django shell outside the test run, `make_password("x")` still starts with `pbkdf2_sha256$`.
4. During the test run, `make_password("x")` starts with `md5$`, and `check_password` accepts the right password and refuses a wrong one.

## Numbered cases (each becomes a test in `quotes/tests/test_password_hashing.py`)
1. During a test run the active hasher is the fast one: a new hash starts with `md5$` and verifies.
2. `freight_quote_clone/settings.py` defines no `PASSWORD_HASHERS`, so real use gets Django's default.
3. Django's default list starts with `PBKDF2PasswordHasher`.
4. With Django's default list switched on for one test, a password hashes to `pbkdf2_sha256$...`, the right password verifies and a wrong one does not.
5. The test runner is the one named in `TEST_RUNNER`, and it restores the settings when the run ends (a unit test of the runner's two methods).
6. With the real hasher: registering stores a `pbkdf2_sha256$` hash, the right password then signs in and a wrong one gets the usual 400 (D-092).
7. With the real hasher: an unknown email gets the same 400 and message as a wrong password.
8. With the real hasher: an account with an unusable password (the legacy account made by migration 0008) cannot sign in.
9. With the real hasher: an older, weaker PBKDF2 hash still signs in and is replaced by a current one.

## Definition of done
`manage.py test`, `ruff check .`, `ruff format --check .`, `makemigrations --check` pass; the new tests failed before the runner existed (case 1; the others guard what must not change); mutation checks (`PASSWORD_HASHERS` added to `settings.py`; the runner not named in `TEST_RUNNER`; the runner never restoring the setting; registration storing the password unhashed; sign-in not checking the password; the end-to-end tests run with the fast hasher) are each caught; the full suite timed before and after on the same machine with `--durations`; the CI run after the push passes and its time is reported; README updated.
