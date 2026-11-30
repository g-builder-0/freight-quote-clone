# Slice 5 front end: the skeleton (implementation plan)

Status: APPROVED by Graham 2026-11-30 ("i approve everything for question 8"). Spec: `slice_05_frontend_skeleton.md`.

## Steps (tests first where a test can fail first)
1. **Scaffold** `frontend/` with the Vite React TypeScript template in a scratch copy, then pin every dependency to the exact version in the spec's facts section and commit the lock file. Check that Vite 8, `@vitejs/plugin-react` 6.3.0 and Vitest 5.1.2 install together; if not, report the conflict before choosing anything else.
2. **Generator script.** `npm run generate:types` runs `openapi-typescript ../docs/openapi.yaml -o src/api/schema.d.ts`.
3. **Tests, red first.** Cases 2 to 5 as Vitest tests and a type-test file; they fail before the code exists.
4. **`src/api/client.ts`.** One `createClient<paths>` call whose base URL is the page's own address; the only importer of `openapi-fetch`. It looks `fetch` up on every call, so tests can replace it.
5. **Placeholder page** (Style A header and the limits panel) and the CSS variables from `slice_05_design_direction.md`.
6. **Vite config:** the `/api` proxy to `http://127.0.0.1:8000` (if P3 is approved).
7. **README and CLAUDE.md** updates; `.gitignore` entries for `node_modules` and build output.
8. **Checks on a fresh clone of the working copy:** `npm ci`, `npm run build`, `npm run typecheck`, lint, `npm test`; then the back-end suite and ruff (Case 7). Mutation checks as in the schema slice: alter `docs/openapi.yaml`, hand-edit the types file, add a second `openapi-fetch` import, and weaken a `@ts-expect-error` case; each must be caught by its test.
9. **Delivery:** Graham gave the agent access to his project folder, so after the patch is verified on a copy the agent applies it there and runs what it can; Graham installs and runs `npm.cmd ci`, the tests, then commits and pushes. Because this is the first front-end commit, the patch also carries `package-lock.json`. The agent does not commit or push.

## Risks I will watch
- **Tool versions.** TypeScript 7 is the newest release but cannot be used with the generator today; the pin to 5.9.3 must be revisited when `openapi-typescript` supports 7.
- **Maintenance mode.** `openapi-fetch` will get no more updates, so the single-file rule is the escape hatch; a later swap changes `client.ts` only.
- **Windows line endings.** The types comparison ignores them, as the back-end test does.
- **Node on your machine.** Vite 8 needs Node 20.19 or newer (22.12 or newer on the 22 line); an older Node fails at install.
- **Generated output wording.** A new `openapi-typescript` release can reword the file; exact pinning is what prevents a surprise failure.

## Questions for Graham (all answered 2026-11-29 and 2026-11-30)
1 to 6 are recorded with his words in the spec. 7: Node 26.13.1 and npm 11.20.0. 8: "i approve everything for question 8".
