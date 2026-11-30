// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { STATES } from "./states";
import { ZIP_PATTERN } from "./postal";

const frontendDir = fileURLToPath(new URL("../..", import.meta.url));
const repoFile = (path: string) => readFileSync(join(frontendDir, "..", path), "utf8");

test("the state dropdown holds exactly the codes the back end accepts", () => {
  const source = repoFile("quotes/validators.py");
  const block = /US_STATE_CODES = frozenset\(([\s\S]*?)\.split\(\)/.exec(source)?.[1];
  expect(block, "could not find US_STATE_CODES in quotes/validators.py").toBeTruthy();
  const backEnd = [...(block ?? "").matchAll(/"([^"]*)"/g)]
    .map((m) => m[1])
    .join(" ")
    .split(/\s+/)
    .filter(Boolean)
    .sort();
  const frontEnd = STATES.map((s) => s.code).sort();
  expect(
    frontEnd,
    "frontend/src/form/states.ts differs from US_STATE_CODES in quotes/validators.py: update states.ts",
  ).toEqual(backEnd);
  expect(frontEnd.length).toBe(51);
});

test("the ZIP pattern equals the postal code pattern in docs/openapi.yaml", () => {
  const yaml = repoFile("docs/openapi.yaml");
  const published = /origin_postal_code:\s+type: string\s+pattern: (\S+)/.exec(yaml)?.[1];
  expect(published, "could not find origin_postal_code pattern in docs/openapi.yaml").toBeTruthy();
  expect(
    ZIP_PATTERN.source,
    "frontend/src/form/postal.ts differs from the postal code pattern in docs/openapi.yaml: update postal.ts",
  ).toBe(published);
});
