// Generates src/api/schema.d.ts from ../docs/openapi.yaml.
// Usage: node scripts/generate-types.mjs [outputFile]
// The test suite passes a temporary outputFile to compare against the committed file.
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const frontendDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const spec = join(frontendDir, "..", "docs", "openapi.yaml");
const output = process.argv[2]
  ? resolve(process.argv[2])
  : join(frontendDir, "src", "api", "schema.d.ts");
const cli = join(frontendDir, "node_modules", "openapi-typescript", "bin", "cli.js");

execFileSync(process.execPath, [cli, spec, "-o", output], { stdio: "inherit" });
