# Slice 18 plan: Continuous integration on GitHub

A record, not an approval gate. Departures are written at the bottom.

## Steps
1. Spec drafted; decisions D-078 to D-086 logged.
2. Tests first: `quotes/tests/test_ci_workflow.py` (cases 1 to 11). Run it and confirm it fails because the workflow does not exist, and that the requirements case fails because `ruff` is not pinned.
3. Pin `ruff` in `requirements-dev.txt` (version installed in the project venv).
4. Write `.github/workflows/ci.yml`. Action SHAs were looked up with `gh api` (checkout v7.0.1, setup-python v7.1.0, setup-node v7.2.0).
5. Run the new tests until they pass; then mutation checks, one change at a time, each reverted.
6. Run the full back-end suite with the CI environment (throwaway `SECRET_KEY`, `DEBUG` off, no `.env` values) to catch tests that only pass with Graham's local `.env`.
7. README (CI section, known limits) and CLAUDE.md (section 4 last bullet, definition of done, Linux-workspace note).
8. Full local checks; show Graham the commit message and file list; Graham confirms; commit and push together.
9. After the push: read the first run with `gh run list` and `gh run view --log-failed`; report; fix forward only with Graham's confirmation of each push.

## Files expected
New: `.github/workflows/ci.yml`, `quotes/tests/test_ci_workflow.py`, this spec and plan.
Changed: `requirements-dev.txt`, `README.md`, `CLAUDE.md`, `docs/decisions.md`.
Not changed: application code, `docs/openapi.yaml`, `schema.d.ts`.

## Decisions relied on
D-078 to D-086; D-001 (decision-log format).

## Departures from the plan
- Test counts: back end 758 to 769 (11 new, all in `test_ci_workflow.py`); front end unchanged at 346.
- Test 10 first expected four `npm run` commands; the workflow has three (`npm ci` and `npm test` are not `npm run`). Fixed the test's arithmetic, not the workflow.
- Mutation checks: 20 single changes to the workflow and to `requirements-dev.txt` (a command removed, an unpinned action, a missing `SECRET_KEY`, a secret referenced, a trigger removed, a wrong script name, wrong Python or Node, a floating image, a missing time limit or working directory, write access, unpinned ruff); all caught, none survived.
- The full back-end suite passed twice with the CI environment (throwaway `SECRET_KEY`, `DEBUG` off, no `.env` values): 758 tests before the new test file existed and 769 after. Front-end typecheck, lint, tests and build passed.
- Not done here, as the spec says: the first run on GitHub (after Graham's push).
- The first GitHub run (commit 23d5124): the back-end job passed (6 minutes 39 seconds) and the front-end job failed one test, `draft.test.ts` ("a pickup date that has passed is blanked..."), because the test assumed a Central-time machine and GitHub runs in UTC. Reproduced locally with `TZ=UTC`, fixed in the tests (D-087) in the same way in four files, then the full front-end suite passed in UTC and in local time. A second push is needed to get a green run.
