// @vitest-environment node
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const frontendDir = fileURLToPath(new URL("../..", import.meta.url));

function readLf(path: string): string {
  // A Windows checkout may turn LF into CRLF; that must not fail the test.
  return readFileSync(path, "utf8").replace(/\r\n/g, "\n");
}

test("src/api/schema.d.ts matches what docs/openapi.yaml generates", () => {
  const tempFile = join(mkdtempSync(join(tmpdir(), "fqc-types-")), "schema.d.ts");
  execFileSync(process.execPath, ["scripts/generate-types.mjs", tempFile], {
    cwd: frontendDir,
    stdio: "pipe",
  });
  const fresh = readLf(tempFile);
  const committed = readLf(join(frontendDir, "src/api/schema.d.ts"));
  expect(
    committed === fresh,
    "src/api/schema.d.ts is out of date with docs/openapi.yaml. " +
      "Run `npm run generate:types` in frontend/ and commit the result.",
  ).toBe(true);
});
