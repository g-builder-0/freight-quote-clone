# Slice 5 front end: the skeleton (spec)

Status: APPROVED by Graham 2026-11-30 (router and addresses, styling, dev proxy, no data-fetching library, placeholder page, TypeScript pin, Node version, and "i approve everything for question 8": the cases, the definition of done and the plan). Plan in `slice_05_frontend_skeleton_plan.md`. Built 2026-11-30; see the decisions rows.

## Goal
Create the `frontend/` project (React, TypeScript, Vite) with the type generator, the one typed API client and the two guard tests, plus one placeholder page that proves the front end can talk to the back end. No real screen is built here; each screen gets its own spec and screenshots later.

## Decided by Graham (his words)
- Types come from the schema: "I agree with your suggestion to use a generator script in the front end and to use openapi-typescript".
- The client is `openapi-fetch`, pinned to one exact version, and only `frontend/src/api/client.ts` imports it: "I choose option 1 together with the single-file rule."
- Two guard tests: "i think we should implement both of these tests". The backend one (`docs/openapi.yaml` must match what the code generates) is built and pushed (commit e6183cc). The front-end one (the types file must match `docs/openapi.yaml`) is built here. Because of this the generated types file is committed, so a fresh clone builds without a generator step.
- Visual style is Style A with "?" help pop-ups ("option 3. Style A with help text pop ups for customers who need it"). Values are in `slice_05_design_direction.md`.
- Four screens, one per step of the customer's journey: (1) quote request form, (2) quotes, (3) booking, (4) booking confirmed. The class preview, limits and price preview live inside screen 1 ("the helper features should live inside step 1"; his reasoning: "the point of those helpers is to make it easier for customers to make a quote request"). Screen 4 is one screen, with the confirmation, the bill of lading, the labels and cancel together ("i want 1 screen for step 4").
- No authentication for now (recorded as a known limitation in `docs/decisions.md`).
- Graham's machine: Node 26.13.1 and npm 11.20.0, installed 2026-11-30. His PowerShell blocks `npm.ps1`, so commands for him are written `npm.cmd` unless he changes the execution policy.

## Facts checked on 2026-11-29 (not decisions)
- Current versions on npm: `openapi-typescript` 7.13.0, `openapi-fetch` 0.17.0 (released 2026-02-11; the maintainers' December 2025 notice says it is in maintenance mode), `vite` 8.4.0, `react` 19.3.1, `vitest` 5.1.2, `@vitejs/plugin-react` 6.3.0, `typescript` 7.0.2 (latest) and 5.9.3 (latest 5.x). Vite 8 needs Node `^20.19.0 || >=22.12.0`.
- `openapi-typescript` 7.13.0 declares `typescript ^5.x` as a peer dependency. `npm install` with TypeScript 7.0.2 was refused with a dependency conflict; with 5.9.3 it installed cleanly.
- In a scratch project (not in the repo), the pinned packages generated `schema.d.ts` from the committed `docs/openapi.yaml` (1135 lines, 12 paths, identical on a second run). A sample client then type-checked: reading `.units` on the limits response failed to compile (the field is `unit`), and a cancel body with `nope` instead of `reason` failed to compile. The error branch of each call was usable without extra typing.
- The back end has no CORS setup and no CORS package. Its `ALLOWED_HOSTS` default is `localhost,127.0.0.1`.
- `GET /api/limits/` returns `unit` (weight_lb, length_in, width_in, height_in, each with min and max) and `text` (special_instructions_max, cancel_reason_max).

## Decided by Graham on 2026-11-29 and 2026-11-30 (his words, in order)
- **P1 Router and addresses** (his words: "as long as those addresses would make sense to the target customer, I will go with them"). React Router, with `/` (form), `/requests/:id/quotes` (quotes), `/quotes/:id/book` (booking) and `/bookings/:id` (confirmed). Each screen has its own address, so the back button and a reload work. The skeleton registers only `/`.
- **P2 Styling** ("i approve"). Plain CSS with the Style A values as CSS variables (colors, type sizes, spacing, radius). No CSS framework.
- **P3 Dev connection** ("i approve the vite proxy"; switching to CORS later is about five small edits, one backend package and settings, the client's base URL in `client.ts`, and removing the proxy block). The Vite dev server forwards `/api` to Django at `http://127.0.0.1:8000`, so the browser sees one origin and the back end needs no CORS change. The client's base URL is the page's own address (found while building: a request with an empty base URL cannot be made in the tests, which run without a browser).
- **P4 Server data** ("These reasons make sense. I approve."; screens call small hooks such as `useLimits()`, never the client directly, so a library can be added later without touching screens). No data-fetching library for now: each screen calls the client from small hooks and keeps its own state. The price preview will need a short delay (debounce) while the shopper types; that is written when screen 1 is built.
- **P5 TypeScript 5.9.3, pinned exactly** ("i approve"), not 7.0.2, because of the peer conflict above. Every dependency is pinned to an exact version (no `^`), with the lock file committed.
- **P6 Tests** (part of "i approve everything for question 8"). Vitest with Testing Library and jsdom, run by `npm test`; the server is replaced by a fake `fetch` in tests.
- **P7 The placeholder page** ("i approve"). A Style A header (navy) and one panel that reads `GET /api/limits/` through the client and lists the weight, length, width and height limits. If the call fails it shows a plain message ("We could not load the limits. Please try again.", wording for Graham to approve), not the technical error.
- **P8 Layout** (part of "i approve everything for question 8"). `frontend/src/api/client.ts` (the only file that imports `openapi-fetch`), `frontend/src/api/schema.d.ts` (generated, committed, never edited by hand), `frontend/src/` for pages and components, `frontend/scripts/` for the generator and the check.

## Cases (each becomes a test unless marked manual)
1. **Fresh clone builds.** `npm ci` then `npm run build` succeed with no generator step (manual, run by the agent on a fresh clone).
2. **Types are current.** A test regenerates the types from `../docs/openapi.yaml` into a temporary file and compares it with `src/api/schema.d.ts`, ignoring line endings. It fails, with a message naming the generate command, when they differ (checked by changing one character in `docs/openapi.yaml` and by editing the types file by hand).
3. **Single-file rule.** A test fails if any file under `src/` other than `src/api/client.ts` imports `openapi-fetch`.
4. **The client is typed.** `npm run typecheck` passes, and a test file contains calls that must NOT compile (a wrong response field, a wrong request body) marked `@ts-expect-error`, so the check fails if TypeScript ever stops catching them.
5. **Limits panel.** With a fake `fetch` returning a limits response, the page shows each limit it was given. With a fake 500 or a network failure it shows the plain message and no technical text.
6. **Proxy (manual).** With Django running on port 8000 and `npm run dev`, the page shows the real limits from the API (Graham runs it; the agent shows a screenshot).
7. **Back end untouched.** The back-end suite still reports 418 tests OK; ruff is clean.

## Definition of done
- Cases 1 to 5 and 7 pass; case 6 shown to Graham.
- `npm run typecheck`, the lint script and `npm test` pass; every dependency is pinned exactly; the lock file is committed; `node_modules` is ignored by git.
- `README.md` has run instructions for the front end (generic wording, for anyone who clones the project), and `CLAUDE.md` lists the front-end commands, the single-file rule and "never edit `schema.d.ts` by hand".
- Decisions rows written for `docs/decisions.md`.

## Out of scope
The four real screens (each gets its own spec, help pop-up wording and phone and desktop screenshots); error, warning and success colors (chosen when the first error message is built); one command that starts the whole project, and serving the built front end from Django (decided later); authentication; dark mode.
