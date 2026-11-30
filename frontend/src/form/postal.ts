// Must equal the postal code pattern in docs/openapi.yaml; form/guards.test.ts fails if it drifts.
// Like the API, this checks the shape only, not that the ZIP code exists.
export const ZIP_PATTERN = /^\d{5}(-\d{4})?$/;
