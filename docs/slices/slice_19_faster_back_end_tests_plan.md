# Slice 19 plan: Faster back-end tests

A record, not an approval gate. Departures are written at the bottom.

## Steps
1. Measure (done): full run with `--durations 40` and one timed hash. Results are in the spec.
2. Spec drafted; decisions D-088 to D-091 logged.
3. Tests first: `quotes/tests/test_password_hashing.py` (cases 1 to 5). Run it and confirm case 1 fails because the hash is still `pbkdf2_sha256$`.
4. Add `freight_quote_clone/test_runner.py` (a `DiscoverRunner` subclass that enables `override_settings(PASSWORD_HASHERS=[MD5])` in `setup_test_environment` and disables it in `teardown_test_environment`) and `TEST_RUNNER` in `settings.py`.
5. Run the new tests until they pass; mutation checks, one change at a time, each reverted.
6. Run the whole suite with `--durations 15`; compare with 769 s; report the slowest remaining tests.
7. README; spec status.
8. Show Graham the commit message and file list; commit and push after his confirmation; read the CI run with `gh run` and report the back-end job's time.

## Files expected
New: `freight_quote_clone/test_runner.py`, `quotes/tests/test_password_hashing.py`, this spec and plan.
Changed: `freight_quote_clone/settings.py` (one line), `README.md`, `docs/decisions.md`, `docs/slices/slice_18_github_ci.md` (status line only, left over from Slice 18).
Not changed: application code, test helpers, the CI workflow, `docs/openapi.yaml`, `schema.d.ts`.

## Decisions relied on
D-088 to D-091; D-078 to D-085 (CI runs `manage.py test`, so it gets the same speed-up).

## Departures from the plan
- Result, same machine: 769 tests in 769 s before; 774 tests (769 plus 5 new) in 17.2 s after the runner; 778 tests (4 more real-hasher end-to-end tests, D-092) in 25 s at the end. The slowest tests are now the deliberate real-hasher ones at 1.5 to 2.3 s each; the next slowest take 0.5 to 1.5 s (the carrier-update command tests, which make a short network call).
- Test 5 stubs Django's own `setup_test_environment` (it refuses to run twice) and imports the runner inside the test, so cases 1 to 4 fail or pass on their own first.
- Mutation checks: 5 single changes (runner not named in `TEST_RUNNER`, weak hasher set in `settings.py`, runner never restores the setting, runner keeps the slow hasher, runner never switches it on); all caught. After adding the end-to-end tests: registration storing the password unhashed, sign-in skipping the password check and the end-to-end tests running with the fast hasher; all caught (a harmless control change survived, as it should). Cases 7 to 9 were not each mutated on their own.
- Graham asked whether reusing a stored hash would make tests less reliable. It would not, but every real login would still cost 0.77 s, so D-089 chose the fast hasher and lists the other as the alternative.
- Graham asked to make sure the real hasher really works in production, so cases 6 to 9 were added (D-092) after the first build.
- `docs/slices/slice_18_github_ci.md` also changes: its status line now says Done (left over from Slice 18).
