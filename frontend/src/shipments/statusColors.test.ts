// @vitest-environment node
// Slice 20: every shipment status has colours of its own, readable enough (WCAG AA, 4.5 to 1).
// jsdom does not load the stylesheet, so this reads `styles.css` as text (D-098).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { STATUSES } from "../api/shipmentReads";

// Comments are removed first so one above a rule cannot be read as part of its selector.
const css = readFileSync(fileURLToPath(new URL("../styles.css", import.meta.url)), "utf-8").replace(
  /\/\*[\s\S]*?\*\//g,
  "",
);

const variables = new Map<string, string>();
for (const m of css.matchAll(/(--[\w-]+):\s*([^;]+);/g)) variables.set(m[1], m[2].trim());

function resolve(value: string): string {
  const v = value.trim();
  const ref = /^var\((--[\w-]+)\)$/.exec(v);
  return ref ? resolve(variables.get(ref[1]) ?? "") : v.toLowerCase();
}

// The declarations of the rule whose selector list contains this exact selector.
function declarations(selector: string): Map<string, string> {
  for (const rule of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    const selectors = rule[1].split(",").map((s) => s.trim());
    if (!selectors.includes(selector)) continue;
    const found = new Map<string, string>();
    for (const d of rule[2].matchAll(/([\w-]+):\s*([^;]+);/g)) found.set(d[1], d[2].trim());
    return found;
  }
  return new Map();
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const colours = (status: string) => {
  const rule = declarations(`.shipment-status.status-${status}`);
  return { background: resolve(rule.get("background") ?? ""), text: resolve(rule.get("color") ?? "") };
};

test("every status has a background and a text colour of its own, written as a hex colour", () => {
  for (const status of STATUSES) {
    const { background, text } = colours(status);
    expect(background, `${status} background`).toMatch(/^#[0-9a-f]{6}$/);
    expect(text, `${status} text`).toMatch(/^#[0-9a-f]{6}$/);
  }
});

test("no two statuses share a background", () => {
  const backgrounds = STATUSES.map((status) => colours(status).background);
  expect(new Set(backgrounds).size).toBe(STATUSES.length);
});

test("every status's text is at least 4.5 to 1 against its background", () => {
  for (const status of STATUSES) {
    const { background, text } = colours(status);
    expect(contrast(background, text), status).toBeGreaterThanOrEqual(4.5);
  }
});
