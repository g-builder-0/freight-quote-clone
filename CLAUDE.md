# CLAUDE.md — Freight Quote Clone

Django + Django REST Framework clone of the quoting/booking side of Freightquote (LTL freight).
All carriers, tariffs, fees and margins are SIMULATED and illustrative. No real carrier is called.

## Commands
Human runs these in the PyCharm venv on Windows. The agent's Linux workspace uses a separate venv at
`$HOME/venvs/freight` (Python 3.13, same pinned requirements); it is session-local and may need recreating with
`uv venv --python 3.13` + `uv pip install -r requirements.txt`. Never create a venv inside this folder from Linux.

- Install: `pip install -r requirements-dev.txt`
- Migrate: `python manage.py migrate`
- Run server: `python manage.py runserver`
- Tests: `python manage.py test`
- A slice is NOT finished until the full test suite passes.
- Lint: `ruff check .` and format check `ruff format --check .` (config in ruff.toml)
- Definition of done for any step: `python manage.py test` AND `ruff check .` both pass.
- API schema: `docs/openapi.yaml` is generated, never edited by hand. After any change that affects the API (a view, a serializer, a limit, a status code), regenerate it with `python manage.py spectacular --file docs/openapi.yaml` and commit it with the change. A test fails if it is out of date.
- Front end (`frontend/`, React + TypeScript + Vite; run in `frontend/`; on Windows PowerShell use `npm.cmd` if scripts are blocked): `npm ci`, `npm run dev` (proxies `/api` to Django on port 8000), `npm run build`, `npm run typecheck`, `npm run lint`, `npm test`.
- Front-end types: `frontend/src/api/schema.d.ts` is generated from `docs/openapi.yaml` and committed; never edit it by hand. After `docs/openapi.yaml` changes, run `npm run generate:types` and commit the result. A test fails if it is out of date.
- Front-end rules: only `frontend/src/api/client.ts` may import the request library (a test enforces it); screens call small hooks (such as `useLimits`), never the client directly; every dependency is pinned to an exact version; styling is plain CSS with the Style A variables in `frontend/src/styles.css` (see `docs/slices/slice_05_design_direction.md`). Help pop-up wording in `frontend/src/components/helpTexts.ts` was approved word for word; change it only with Graham's approval. The state list and ZIP pattern in `frontend/src/form/` are copies of back-end data, guarded by `frontend/src/form/guards.test.ts`.

## Workflow rules
- Work in vertical slices; start each slice in plan mode and wait for approval before coding.
- Each slice has a spec in docs/slices/ and a definition of done (runnable tests).
- Never invent expected values. Worked examples in the spec are written by the human; tests must use them.
- Log decisions in docs/decisions.md. Do not edit docs/intervention_log.md (the human owns it).
- Commit and push in a single chained command, with the commit message shown and the names of the files being committed listed. The human confirms before it runs.

## Domain rules (human to confirm/extend after writing the primer)
- Quotes are immutable once created.
- Money is `Decimal`, never float.
- A booking always references exactly one quote.
- An expired quote cannot be booked.
- Freight classification logic lives in one replaceable module.
- Booking lifecycle: booked -> picked up -> in transit -> delivered; cancelled allowed; invalid transitions rejected.
- Each shipper account sees only its own quotes and bookings.

## Conventions
- Follow patterns already used in shippo-clone and fishbowl-clone where they fit.
- Tests live beside each app in tests/ modules.
