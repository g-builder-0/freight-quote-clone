# Slice 18: Continuous integration on GitHub

Status: Done (2026-12-09). Commit 23d5124 was pushed; its first run failed one time-zone-dependent front-end test, fixed in 0bf4a16 (D-087); that run (48380750011) passed both jobs, back end in 4m57s and front end in 45s. Requested by Graham ("let's add CI as the next slice", after asking why the project's checks should run on GitHub's machines rather than in a session of the agent's own).

## Goal
Every push to `master` and every pull request runs the project's full checks on a clean GitHub machine, so "does it pass from a fresh clone" is answered automatically and shown on the commit. This replaces the manual clean-clone step in CLAUDE.md section 4. No application code changes.

## In scope
- One workflow, `.github/workflows/ci.yml`, with two parallel jobs: back end and front end (D-078 to D-083).
- A test that reads the workflow and fails if it drifts from the project's definition of done (D-085).
- Pinning `ruff` in `requirements-dev.txt` so a CI run does not change without a commit (D-084).
- README: how CI works, what it does not cover.
- CLAUDE.md: the "after the push" rule, the definition of done and the Linux-workspace note (D-086).

## Out of scope
- Deploying, releases, scheduled runs, coverage reports, a status badge.
- Branch protection or required checks. These are GitHub settings, not files in the repo; Graham decides if he wants them.
- Dependabot or other automatic update of the pinned actions.
- Making the back-end suite faster. It runs 758 tests in about 15 minutes locally; the cause has not been measured and is not changed here.
- A Windows or macOS run. The project is developed on Windows and CI runs on Linux; that difference is a feature (it finds code that only works on one system) and a known limit (the Windows case is only tested locally).

## Rules
- Triggers: a push to `master`, any pull request, and a manual run from the Actions page.
- A newer run on the same branch or pull request cancels the older one still running.
- The workflow can only read the repository (`contents: read`). It uses no secrets.
- Back-end job (Ubuntu, Python 3.13): install `requirements-dev.txt`, then `ruff check .`, `ruff format --check .`, `python manage.py makemigrations --check --dry-run`, `python manage.py test`.
- Front-end job (Ubuntu, Node 22, in `frontend/`): `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.
- `SECRET_KEY` has no default in settings, and `.env` is not in the repository, so the back-end job sets a throwaway `SECRET_KEY` in the workflow. It is not a secret and protects nothing.
- Every action is pinned to a full commit SHA with its version in a comment.

## Worked examples
Drafted by the agent from CLAUDE.md's definition of done; Graham to confirm or change.

1. Graham pushes a commit whose tests pass: both jobs finish green and the commit shows a green tick.
2. A commit leaves `docs/openapi.yaml` out of date: the back-end job fails at `manage.py test` and `gh run view <id> --log-failed` shows the failing test.
3. A commit has an unformatted file: the back-end job fails at `ruff format --check .`.
4. A model change has no migration: the back-end job fails at `makemigrations --check`.
5. A commit leaves `schema.d.ts` out of date or breaks a type: the front-end job fails (`npm test` or `typecheck`).
6. Two pushes in quick succession: the first run is cancelled, the second completes.
7. Someone removes the `npm run lint` step from the workflow: the workflow test fails locally, before the push.

## Numbered cases (each becomes a test in `quotes/tests/test_ci_workflow.py`)
1. `.github/workflows/ci.yml` exists and is valid YAML.
2. It runs on a push to `master`, on `pull_request`, and on `workflow_dispatch`.
3. Its permissions are exactly `contents: read`, and it references no `secrets.`.
4. It cancels a superseded run (a concurrency group with `cancel-in-progress`).
5. It has exactly two jobs, `backend` and `frontend`, each on `ubuntu-24.04` with a `timeout-minutes`.
6. Every `uses:` is a full 40-character commit SHA followed by a `# vX.Y.Z` comment.
7. The back-end job checks out, sets up Python 3.13, installs `requirements-dev.txt`, and then runs the four commands above, in that order.
8. The back-end job sets a non-empty `SECRET_KEY` (and no other secret-like variable).
9. The front-end job checks out, sets up Node 22 with the npm cache keyed on `frontend/package-lock.json`, and runs the five commands above in `frontend/`, in that order.
10. Every `npm run <name>` in the workflow is a script in `frontend/package.json`.
11. Every line in `requirements.txt` and `requirements-dev.txt` is pinned with `==` (or is an `-r` include), which makes `ruff` pinned.

## Definition of done
`manage.py test`, `ruff check .`, `ruff format --check .` and, in `frontend/`, `npm test`, `typecheck`, `lint` and `build` pass; the new tests failed before the workflow existed; mutation checks on the workflow (each of: a command removed, an action left unpinned, `SECRET_KEY` removed, a secret referenced, a trigger removed, a wrong npm script name) are each caught by a test; the back-end suite also passes with the settings the workflow uses (no `.env`, `DEBUG` off); README and CLAUDE.md updated; after Graham's push, the first real run on GitHub is read with `gh run` and its result reported.

## Known limit
The workflow cannot be run on GitHub before it is pushed. The tests check its shape, not that GitHub accepts it. The first run after the push is the real check, and a fix may follow.
