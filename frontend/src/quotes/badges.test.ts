import { expect, test } from "vitest";
import { badgesByQuote, initials, LOGO_COLORS, logoColor } from "./badges";
import { quote } from "../test/quoteData";

const q = (id: number, total: string, transit_days: number, bookable = true) =>
  quote({ id, carrier: { code: `c${id}`, name: `Carrier ${id}` }, total, transit_days, bookable });

// Slice 7 example 1 (totals and days are Slice 3's Case 1 quotes).
test("the cheapest quote gets Lowest price, the fastest gets Fastest, the middle neither", () => {
  const badges = badgesByQuote([q(1, "773.62", 4), q(2, "913.85", 3), q(3, "1085.04", 2)]);
  expect(badges.get(1)).toEqual(["Lowest price"]);
  expect(badges.get(3)).toEqual(["Fastest"]);
  expect(badges.has(2)).toBe(false);
});

// Example 2
test("one quote that is both cheapest and fastest gets both badges", () => {
  const badges = badgesByQuote([q(1, "400.00", 1), q(2, "500.00", 2), q(3, "600.00", 3)]);
  expect(badges.get(1)).toEqual(["Lowest price", "Fastest"]);
  expect(badges.size).toBe(1);
});

// Example 3
test("quotes that cannot be booked get no badge and are ignored", () => {
  const badges = badgesByQuote([q(1, "100.00", 1, false), q(2, "500.00", 3), q(3, "600.00", 2)]);
  expect(badges.has(1)).toBe(false);
  expect(badges.get(2)).toEqual(["Lowest price"]);
  expect(badges.get(3)).toEqual(["Fastest"]);
});

test("with only one bookable quote nobody gets a badge", () => {
  expect(badgesByQuote([q(1, "500.00", 2), q(2, "100.00", 1, false)]).size).toBe(0);
  expect(badgesByQuote([q(1, "500.00", 2)]).size).toBe(0);
  expect(badgesByQuote([]).size).toBe(0);
});

// Example 4
test("a tie gives every tied quote the badge; a tie among all gives none", () => {
  const tie = badgesByQuote([q(1, "500.00", 3), q(2, "500.00", 2), q(3, "600.00", 1)]);
  expect(tie.get(1)).toEqual(["Lowest price"]);
  expect(tie.get(2)).toEqual(["Lowest price"]);
  expect(tie.get(3)).toEqual(["Fastest"]);
  const allSame = badgesByQuote([q(1, "500.00", 3), q(2, "500.00", 2), q(3, "500.00", 1)]);
  expect([...allSame.values()].flat()).toEqual(["Fastest"]);
  const allSameDays = badgesByQuote([q(1, "500.00", 2), q(2, "400.00", 2)]);
  expect([...allSameDays.values()].flat()).toEqual(["Lowest price"]);
});

test("totals are compared as numbers, not as text", () => {
  const badges = badgesByQuote([q(1, "1000.00", 2), q(2, "999.00", 3)]);
  expect(badges.get(2)).toEqual(["Lowest price"]);
});

// Case 10
test("initials: first letters of the first two meaningful words; empty gives none", () => {
  expect(initials("Mid")).toBe("M");
  expect(initials("Fast and pricey")).toBe("FP");
  expect(initials("Cheap and Slow")).toBe("CS");
  expect(initials("Three Word Name")).toBe("TW");
  expect(initials("")).toBe("");
});

test("a carrier name always gets the same color, from the fixed five", () => {
  expect(logoColor("Mid")).toBe(logoColor("Mid"));
  for (const name of ["Mid", "Fast and pricey", "Cheap and Slow", "", "X"]) {
    expect(LOGO_COLORS).toContain(logoColor(name));
  }
  expect(new Set(LOGO_COLORS).size).toBe(5);
});

test("the color is picked by the sum of the letters' code points, so all five colors are used", () => {
  // "A" is 65, "B" is 66, and so on; 65 mod 5 is 0.
  expect(["A", "B", "C", "D", "E"].map(logoColor)).toEqual(LOGO_COLORS);
  expect(logoColor("AB")).toBe(LOGO_COLORS[(65 + 66) % 5]);
});
