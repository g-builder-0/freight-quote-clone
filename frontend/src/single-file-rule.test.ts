// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const srcDir = fileURLToPath(new URL(".", import.meta.url));
// Built from two pieces so this file does not contain the package name itself.
const packageName = "openapi" + "-fetch";
const allowed = join("api", "client.ts");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx|js|jsx|mjs)$/.test(entry.name) ? [path] : [];
  });
}

test("only src/api/client.ts imports the request library", () => {
  const offenders = sourceFiles(srcDir)
    .filter((file) => relative(srcDir, file) !== allowed)
    .filter((file) => readFileSync(file, "utf8").includes(packageName))
    .map((file) => relative(srcDir, file));
  expect(
    offenders,
    `Only src/api/client.ts may use ${packageName}. Found it in: ${offenders.join(", ")}`,
  ).toEqual([]);
});
