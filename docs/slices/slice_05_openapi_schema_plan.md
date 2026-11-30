# Slice 5 backend change 5: OpenAPI schema, implementation plan

Status: APPROVED by Graham 2026-11-29 ("i approve the plan"; "i approve keeping serializers in their own file"). Spec: `slice_05_openapi_schema.md`. Built; see the decisions rows.

## Steps (tests first, as in the earlier Slice 5 changes)
1. **Dependency and settings.** Add `drf-spectacular==<exact version>` to `requirements.txt` (re-check the current release first; the trial used 0.30.0). Add `drf_spectacular` to `INSTALLED_APPS`, set `REST_FRAMEWORK["DEFAULT_SCHEMA_CLASS"]`, and add `SPECTACULAR_SETTINGS` with the title, the version, `SERVE_INCLUDE_SCHEMA: False` and `ENUM_NAME_OVERRIDES` for the two location type enums.
2. **Tests, red first.** New `quotes/tests/test_openapi_schema.py` for Cases 1 to 8. Run the suite and show the new tests failing; the existing tests must stay as they are.
3. **Describing serializers** in a new `quotes/schema_serializers.py`, kept apart from `serializers.py` so it is plain that they are not used for validation: the booking body (two contacts and `special_instructions`), the cancel body (`reason`), the labels response, the bill of lading response, the limits response, the quotes list response and one shape for the field-error and `{"detail": ...}` bodies. The maximum lengths come from the constants in `quotes/contacts.py`.
4. **`extend_schema` on the views** in `quotes/views.py`: request, success response with the real status code, and the error responses listed in the spec, for each action and view that needs one. No line inside any view method changes.
5. **Schema endpoint:** `GET /api/schema/` in `freight_quote_clone/urls.py`, no authentication, GET only.
6. **Generate and commit the file:** run `python manage.py spectacular --file docs/openapi.yaml`, check it by eye against the spec and add it to the patch.
7. **README and docs:** one Endpoints row, a short "regenerate the schema" note, a line in `CLAUDE.md` that the file is generated and never edited by hand; spec and plan copied to `docs/slices/` by Graham; decisions rows drafted by the agent for `docs/decisions.md`.
8. **Checks:** `python manage.py test`, `ruff check .`, `ruff format --check .`, `makemigrations --check` (no model change, so no migration). Report test counts (the suite is 399 now).
9. **Delivery:** a patch against a baseline copy (verified with `git apply` on a copy), sent with the decisions rows; Graham applies, tests, deletes the patch, commits and pushes. The agent does not commit or push.

## Risks I will watch
- **Two copies of the same facts.** The describing serializers restate what validation already enforces. Cases 4, 7 and 8 are the guard; they check the schema against real behaviour, not against itself.
- **Byte-for-byte equality (Case 5)** assumes the generator gives identical output on every run. I will run it repeatedly before relying on it, and say so if it does not.
- **A version bump** can change the generated file. The exact pin and Case 5 make that a deliberate, visible change.
- **No view logic changes.** The existing 399 tests passing unchanged is the proof.
