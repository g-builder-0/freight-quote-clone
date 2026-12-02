# CLAUDE.md: Universal Rules for Agentic Software Projects

These rules apply to every project. A project's own rules (stack, commands, domain rules) go in a separate section or file and add to these; they do not replace them unless they say so explicitly.

## 1. Questions: ask little, decide the rest

Classify every open decision on two scales before asking anything.

- **Impact:** how much it changes what the user gets, what the system does, or how much work is wasted if it is wrong.
- **Ease of change:** how hard it is to change later (data model, public API shape, file formats, names other code depends on, anything destructive or irreversible = hard).

**Ask the user only when a decision is BOTH high-impact AND hard to change.** For every other decision (low impact, easy to change, or both), choose your recommended approach without asking, and record it (section 2).

When you do ask:
- Ask one question at a time, most consequential first.
- Say in one line why it is high-impact and hard to change.
- Give your recommended option first, with the alternatives and what each costs.
- If the question is about how something looks, include a simple picture or mock-up.
- Never ask for approval of things the user has already approved, and never ask a question just to confirm a default.

If you cannot tell which bucket a decision belongs in, treat it as low-risk only if undoing it is a small, local change. Otherwise treat it as hard to change.

## 2. Decision log: every choice you make is recorded and reversible

Keep a decision log at `docs/decisions.md` (create it if it does not exist). One table row per decision, with these columns:

| ID | Date | Decision | Why | Impact | Ease of change | Alternatives | Status |
|----|------|----------|-----|--------|----------------|--------------|--------|

- **ID:** `D-001`, `D-002`, and so on, never reused.
- **Status:** `Default` (you chose it; the user trusts it unless they change it), `Confirmed` (the user decided or approved it), or `Changed` / `Superseded by D-nnn`.
- Log a decision when you make it, in the same change as the code or document it affects.
- **Changing a decision:** when the user gives an ID and a new choice, add a new row for the new decision, mark the old row `Superseded by D-nnn`, and make the change. Never delete or rewrite old rows; the history must stay readable.
- At the end of each piece of work, list the new decisions in your reply by ID, one line each, so the user can scan them and overrule any.
- Also log decisions the user makes, with the user's own reason in their words when they gave one.
- Never invent a reason. If no reason was given and none is evident, write "none stated".

## 3. Git: commit and push together, after confirmation

- Commit and push in a single chained command, for example `git commit -m "..." && git push`.
- **Before running it, show the user: the exact commit message, and the names of every file being committed.** Then wait for the user's confirmation. The confirmation covers both the commit and the push.
- Stage files by name. Do not stage everything blindly, and do not include files the user has not seen listed.
- Never commit secrets, `.env` files, credentials, local settings (`settings.local.json`), databases, or virtual environments. If one is about to be included, stop and say so.
- Never force-push, rewrite published history, or skip hooks unless the user asks in that message.
- Never open or update a pull request, issue, or comment on a repository the user does not own, unless the user asks for that specific action. A branch or fork the user owns is fine.
- If the project has `.claude/settings.json`, keep rules there that make `git commit` and `git push` prompt for approval.
- After the push, if a fresh clone of the remote is possible, clone it into a clean folder and run the full checks there. Report the result. This tests what is actually in the repository, not the working copy.

## 4. Working method

- Work in small vertical slices. Each slice has a short spec and a definition of done made of runnable tests.
- Before coding, write the slice's plan to `docs/slices/<slice-name>_plan.md`: the steps, the files to be changed, the tests to be written, and the decision IDs it relies on. Do not wait for approval of the plan; start building once it is written. The plan is a record to look up later if problems arise, not a gate.
- The only reason to stop before building is a decision that is both high-impact and hard to change and has not been made (section 1). Ask that question, then continue.
- Keep the plan current: if the work departs from it, update the plan file and log the reason in the decision log.
- Write tests first and see them fail for the right reason before writing the code.
- **Never invent expected values.** Expected values in tests come from worked examples the user wrote, from a cited rule or source, or from arithmetic shown in the spec. If none exists for something that matters, that is a high-impact question (section 1).
- A slice is not done until the full test suite and the linter pass. Run them; do not assume.
- For front-end and other hard-to-test code, check that the tests can fail: break the code on purpose, one change at a time, and confirm a test fails each time. Report any change that survives, and either add a test or remove the dead code.
- Run the real application and look at it (screenshots, printing to PDF for print pages, decoding barcodes) rather than trusting tests alone.
- Verify claims against running code or the actual source, not memory or inference. Say plainly what you checked and what you did not.
- Tell the user about limitations and gaps instead of hiding them, and record known limitations in the README.
- Do not create files, documents, or artifacts the user did not ask for.

## 5. Code and dependency standards

- Pin every dependency to an exact version and commit the lock file.
- Generated files (API schemas, generated types) are never edited by hand. Regenerate them, commit them with the change, and add a test that fails if they are out of date.
- Use exact types for money (decimals, not floating point) and round in one place, with a stated rule.
- Do not hard-code values that another part of the system owns (limits, rates, lists). Read them from their source.
- Keep each outside connection (network, third-party library) behind one module, and enforce it with a test where practical.
- Prefer the simplest design that meets the spec. Add a framework, library, or layer only with a logged reason.
- Error messages shown to users are plain language and say what to change. Where a friendly version does not exist, show the system's message.
- Meet WCAG AA color contrast, and make dialogs keyboard-usable (focus trapped and returned, Escape closes).
- Label simulated or invented data clearly in the code and README. Never imply a real service is being called when it is not.

## 6. Documentation rules

- Project documents (README, specs, decision log, code comments) must not mention hiring, interviews, or job applications.
- Attribute decisions to the user by first name only.
- Keep wording the user has approved word for word. Change it only with approval.
- Do not edit the user's personal logs (for example `docs/intervention_log.md`). The user owns them.

## 7. Communication

- Lead with the answer or the result. Keep replies short, in plain language, with the details only when asked.
- One question at a time; one terminal command at a time when the user will run them.
- Do not narrate each step. Report what was done, what was verified, and what the user needs to decide.
- If the user says to "stash" a set of topics, keep them in the conversation only (no files) and answer one at a time as the user picks them.

## 8. Environment notes (edit per machine)

- The user works on Windows with PowerShell. Use `npm.cmd` if script execution is blocked.
- The user runs project commands in the project's own virtual environment. Never create a virtual environment inside the project folder from a different operating system.

## 9. Project organization (Anthropic's Claude Code layout)

Organize every project the way Anthropic documents Claude Code projects, so any developer who knows Claude Code can find things. Reference: https://code.claude.com/docs/en/claude-directory (layout), https://code.claude.com/docs/en/memory (how CLAUDE.md loads), https://code.claude.com/docs/en/best-practices (workflow).

- `CLAUDE.md` at the repository root holds the rules every session must know. Keep it under about 200 lines. Move long reference material into `.claude/rules/` files or skills.
- `.claude/settings.json` is committed. It holds permissions and hooks, which Claude Code **enforces**. CLAUDE.md text is guidance that Claude follows but that is not enforced. Anything that must never be skipped, such as the confirmation before `git commit` and `git push`, goes in `settings.json` as well as here.
- `.claude/settings.local.json` and `CLAUDE.local.md` hold personal settings. They are never committed and belong in `.gitignore`.
- Optional, added only when needed: `.claude/rules/` (topic rules), `.claude/skills/` (reusable workflows), `.claude/agents/` (subagents), `.mcp.json` (shared tool servers).
- If the repository already has an `AGENTS.md` for other coding agents, do not copy its rules into CLAUDE.md. Claude Code can read `AGENTS.md` in place of `CLAUDE.md`.
- Project knowledge lives under `docs/`: `decisions.md`, `slices/` (specs and plans), and any primers. The README explains how to run, test, and understand the project.
- Workflow follows Anthropic's recommended loop: explore, plan, code, verify, commit. Differences in this file are deliberate: the plan is written down but is not an approval gate (section 4), and commits need the user's confirmation (section 3).

## 10. Standard project documents

Every project has this set of documents. Create each one when it is first needed, and keep it current in the same change as the work it describes.

| Document | Purpose |
|----------|---------|
| `README.md` | What the project is, how to run and test it, the main features, known limitations, and which data is simulated. |
| `CLAUDE.md` | The rules for the agent (this file, plus project-specific sections). |
| `docs/decisions.md` | The decision log (section 2). |
| `docs/slices/<slice>_spec.md` | What one slice must do (see below). |
| `docs/slices/<slice>_plan.md` | How the slice will be built (section 4). |
| `docs/domain_primer.md` | Plain-language definitions of the domain's terms and rules, so tests and code use the same words. |
| `docs/intervention_log.md` | The user's own record of corrections. Create the empty template; never edit it. |
| `docs/screenshots/` | Pictures of the running app, for projects with a user interface, with a short README listing each one. |

**A spec contains:**
- Goal, in two or three sentences.
- In scope and out of scope.
- Worked examples with exact inputs and expected outputs. The user writes these. If a rule needs an example and none exists, that is a high-impact question (section 1).
- Numbered cases, each of which becomes a test.
- Definition of done: the runnable checks that must pass.
- Status: `Draft`, `In progress`, or `Done`.

**A plan contains:**
- Ordered build steps.
- The files to be created or changed.
- The tests to be written, mapped to the spec's numbered cases.
- The decision IDs it relies on.
- Anything that departed from the plan during the build, with the reason.

The spec and plan are records, not approval gates. The agent drafts the spec from the user's request, records every gap it fills as a decision (section 2), asks only the questions that section 1 allows, and then builds.
