# CLAUDE.md — Freight Quote Clone

Django + Django REST Framework clone of the quoting/booking side of Freightquote (LTL freight), with a React front end.
All carriers, tariffs, fees and margins are SIMULATED and illustrative. No real carrier is called. Say so in the code and README wherever it could be mistaken.

The numbered sections are Graham's universal rules for agentic projects. The project's own rules (commands, domain rules, conventions) add to them and do not replace them.

## Commands
Graham runs these in the PyCharm venv on Windows (PowerShell). The same checks run on GitHub Actions
(`.github/workflows/ci.yml`) on every push to `master` and every pull request. If a command in the definition of done
changes, change the workflow and `quotes/tests/test_ci_workflow.py` in the same change.

- Install: `pip install -r requirements-dev.txt`
- Migrate: `python manage.py migrate`
- Run server: `python manage.py runserver`
- Tests: `python manage.py test`
- Lint: `ruff check .` and format check `ruff format --check .` (config in ruff.toml)
- Definition of done for any step: `python manage.py test` AND `ruff check .` both pass (and, for front-end work, the front-end checks below). After the push, the CI run on GitHub must be green too (section 4).
- API schema: `docs/openapi.yaml` is generated, never edited by hand. After any change that affects the API (a view, a serializer, a limit, a status code), regenerate it with `python manage.py spectacular --file docs/openapi.yaml` and commit it with the change. A test fails if it is out of date.
- Front end (`frontend/`, React + TypeScript + Vite; run in `frontend/`; on Windows PowerShell use `npm.cmd` if scripts are blocked): `npm ci`, `npm run dev` (proxies `/api` to Django on port 8000), `npm run build`, `npm run typecheck`, `npm run lint`, `npm test`.
- Front-end types: `frontend/src/api/schema.d.ts` is generated from `docs/openapi.yaml` and committed; never edit it by hand. After `docs/openapi.yaml` changes, run `npm run generate:types` and commit the result. A test fails if it is out of date.

## 1. Questions: ask little, decide the rest
Classify every open decision on two scales before asking anything.
- **Impact:** how much it changes what Graham gets, what the system does, or how much work is wasted if it is wrong.
- **Ease of change:** how hard it is to change later (data model, public API shape, file formats, names other code depends on, anything destructive or irreversible = hard).

**Ask Graham only when a decision is BOTH high-impact AND hard to change.** For every other decision, choose the recommended approach without asking and record it (section 2). If you cannot tell which bucket a decision is in, treat it as low-risk only if undoing it is a small, local change; otherwise treat it as hard to change.

When you do ask:
- One question at a time, most consequential first, with one line on why it is high-impact and hard to change.
- Give the recommended option first, then the alternatives and what each costs.
- If the question is about how something looks, include a simple picture or mock-up.
- Never ask for approval of something already approved, and never ask just to confirm a default.

## 2. Decision log
`docs/decisions.md` records every choice, so each one can be overruled later.
- Rows written before 2026-12-02 have the columns Date, Decision, Why, Alternatives and no ID. They stay as they are; never delete or rewrite an old row.
- From 2026-12-02 new decisions go in a second table in the same file, headed "Decisions with IDs", with the columns ID, Date, Decision, Why, Impact, Ease of change, Alternatives, Status. IDs are `D-001`, `D-002`, and so on, never reused.
- Status is `Default` (the agent chose it; Graham trusts it unless he changes it), `Confirmed` (Graham decided or approved it), or `Changed` / `Superseded by D-nnn`.
- Log a decision when you make it, in the same change as the code or document it affects. Log Graham's own decisions too, with his reason in his words; if none was given and none is evident, write "none stated". Never invent a reason.
- To change a decision, Graham gives its ID and the new choice: add a new row, mark the old row `Superseded by D-nnn`, and make the change.
- At the end of each piece of work, list the new decisions in the reply by ID, one line each, so Graham can scan them and overrule any.
- Do not edit `docs/intervention_log.md`; Graham owns it.

## 3. Working method
- Work in vertical slices. Each slice has a spec in `docs/slices/` and a definition of done made of runnable tests. A slice is NOT finished until the full test suite and the linters pass; run them, do not assume.
- Before coding, write the slice's plan to `docs/slices/<slice>_plan.md`: steps, files to change, tests to write (mapped to the spec's numbered cases), and the decision IDs it relies on. The plan is a record, not an approval gate: start building once it is written. The only reason to stop before building is a decision that is both high-impact and hard to change and has not been made (section 1). Ask that question, then continue. If the work departs from the plan, update the plan and log the reason.
- Never invent expected values. Expected values in tests come from worked examples Graham wrote, a cited rule or source, or arithmetic shown in the spec. If none exists for something that matters, that is a high-impact question (section 1).
- Write tests first and see them fail for the right reason before writing the code.
- For front-end and other hard-to-test code, check that the tests can fail: break the code on purpose, one change at a time, and confirm a test fails each time. Report any change that survives, and either add a test or remove the dead code.
- Run the real application and look at it (screenshots, printing to PDF for print pages, decoding barcodes) rather than trusting tests alone.
- Verify claims against running code or the actual source, not memory or inference. Say plainly what you checked and what you did not.
- Tell Graham about limitations and gaps instead of hiding them, and record known limitations in the README.
- Do not create files, documents or artifacts Graham did not ask for.

## 4. Git: commit and push together, after confirmation
- Commit and push in a single chained command. In Windows PowerShell 5.1, which has no `&&`, use `git commit -F <message file>; if ($?) { git push }`.
- Before running it, show Graham the exact commit message and the names of every file being committed, then wait for his confirmation. The confirmation covers both the commit and the push.
- Stage files by name; do not stage everything blindly or include files Graham has not seen listed.
- Never commit secrets, `.env` files, credentials, `settings.local.json`, databases or virtual environments. If one is about to be included, stop and say so.
- Never force-push, rewrite published history or skip hooks unless Graham asks for it in that message.
- Never open or update a pull request, issue or comment on a repository Graham does not own unless he asks for that specific action. A branch or fork he owns is fine.
- `.claude/settings.json` makes `git commit` and `git push` prompt for approval. Keep it that way; this file is guidance, that file is enforced.
- After the push, verify what is actually in the repository, not the working copy. If the project has CI, read its result (`gh run list`, then `gh run view <id> --log-failed` on a failure) and report it. If it has none, clone the remote into a clean folder, run the full checks there, and report the result.

## 5. Code and dependency standards
- Pin every dependency to an exact version and commit the lock file.
- Generated files (`docs/openapi.yaml`, `frontend/src/api/schema.d.ts`) are never edited by hand. Regenerate them, commit them with the change, and keep the test that fails when they are out of date.
- Money is `Decimal`, never float, rounded in one place with a stated rule.
- Do not hard-code values another part of the system owns (limits, rates, lists); read them from their source.
- Keep each outside connection (network, third-party library) behind one module, enforced by a test where practical. In the front end only `frontend/src/api/client.ts` may import the request library (a test enforces it); screens call small hooks (such as `useLimits`), never the client directly.
- Prefer the simplest design that meets the spec. Add a framework, library or layer only with a logged reason. Front-end styling is plain CSS with the Style A variables in `frontend/src/styles.css` (see `docs/slices/slice_05_design_direction.md`).
- Error messages shown to users are plain language and say what to change. Where no friendly version exists, show the system's message.
- Meet WCAG AA color contrast, and make dialogs keyboard-usable (focus trapped and returned, Escape closes).
- The state list and ZIP pattern in `frontend/src/form/` are copies of back-end data, guarded by `frontend/src/form/guards.test.ts`.

## 6. Documentation
- Project documents (README, specs, decision log, code comments) must not mention hiring, interviews or job applications.
- Attribute decisions to Graham by first name only.
- Keep wording Graham has approved word for word, and change it only with his approval. The help pop-up wording in `frontend/src/components/helpTexts.ts` is one such text.

## 7. Communication
- Lead with the answer or the result. Keep replies short and in plain language, with details only when asked.
- One question at a time; one terminal command at a time when Graham will run them.
- Do not narrate each step. Report what was done, what was verified, and what Graham needs to decide.
- Slice reports: give one comprehensive but concise explanation of at most 150 words (hard ceiling 200). Cover what was built and why, anything that changed behavior beyond the spec, and anything that needs my decision. I will ask follow-up questions on any part that is unclear, so do not pre-explain concepts. The commit message, the decision rows and the file list are not counted and may be as long as they need to be.
- If Graham says to "stash" a set of topics, keep them in the conversation only (no files) and answer one at a time as he picks them.

## 8. Project organization (Anthropic's Claude Code layout)
Layout reference: https://code.claude.com/docs/en/claude-directory. How CLAUDE.md loads: https://code.claude.com/docs/en/memory. Workflow: https://code.claude.com/docs/en/best-practices.
- `CLAUDE.md` at the root holds the rules every session must know; keep it under about 200 lines and move long reference material into `.claude/rules/` files or skills.
- `.claude/settings.json` is committed and holds permissions and hooks, which Claude Code enforces. Anything that must never be skipped, such as the confirmation before `git commit` and `git push`, goes there as well as here.
- `.claude/settings.local.json` and `CLAUDE.local.md` are personal, never committed, and belong in `.gitignore`.
- Add `.claude/rules/`, `.claude/skills/`, `.claude/agents/` or `.mcp.json` only when needed.
- If the repository gets an `AGENTS.md` for other coding agents, do not copy its rules here.
- Workflow is explore, plan, code, verify, commit. Two differences are deliberate: the plan is written down but is not an approval gate (section 3), and commits need Graham's confirmation (section 4).

## 9. Standard project documents
Create each when it is first needed and keep it current in the same change as the work it describes.
- `README.md`: what the project is, how to run and test it, the main features, known limitations, and which data is simulated.
- `docs/decisions.md`: the decision log (section 2).
- `docs/slices/<slice>_spec.md` and `<slice>_plan.md`: one slice's spec and plan. Existing slices use descriptive names, for example `slice_04_tracking_events.md` and `slice_04_tracking_events_plan.md`.
- `docs/domain_primer.md`: plain-language definitions of the domain's terms and rules, so tests and code use the same words.
- `docs/intervention_log.md`: Graham's own record of corrections. Never edit it.
- `docs/screenshots/`: pictures of the running app, with a short README listing each one.

A spec has: a goal in two or three sentences; in scope and out of scope; worked examples with exact inputs and expected outputs (Graham writes them; if a rule needs one and none exists, that is a high-impact question); numbered cases, each of which becomes a test; the definition of done; and a status of `Draft`, `In progress` or `Done`. The agent drafts the spec from Graham's request, records every gap it fills as a decision, asks only what section 1 allows, and then builds.

## Domain rules (Graham to confirm and extend after writing the primer)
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
