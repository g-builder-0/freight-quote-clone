import { expect, test } from "vitest";
import { buildCreateBody } from "../api/createQuotes";
import { SAMPLE_BODY } from "../test/formHelpers";
import { SAMPLE_SAVED_REQUEST } from "../test/quoteData";
import { formFromRequest } from "./refill";

test("a saved request turned into form values and back is the original request", () => {
  const values = formFromRequest(SAMPLE_SAVED_REQUEST as Parameters<typeof formFromRequest>[0]);
  expect(buildCreateBody(values)).toEqual(SAMPLE_BODY);
});
