// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { clearContactSource, contactSourceKey, loadContactSource, saveContactSource } from "./contactSource";

const NOW = new Date(2026, 11, 6, 10, 0, 0); // local clock parts, so the test does not depend on the time zone
const DAY = 24 * 60 * 60 * 1000;
const EMAIL = "dana@example.com";

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

// Cases 2 and 3 of docs/slices/slice_12_contacts_on_repeat_booking.md.
test("a saved pointer comes back as the booking id", () => {
  saveContactSource(EMAIL, 41, NOW);
  expect(loadContactSource(EMAIL, NOW)).toBe(41);
});

test("the pointer holds the id and when it was saved, and no contact data", () => {
  saveContactSource(EMAIL, 41, NOW);
  const stored = JSON.parse(localStorage.getItem(contactSourceKey(EMAIL)) ?? "null");
  expect(stored).toEqual({ version: 1, savedAt: NOW.toISOString(), bookingId: 41 });
});

test("the key belongs to the account: lower case, trimmed, and another account never reads it", () => {
  saveContactSource("  Dana@Example.com ", 41, NOW);
  expect(contactSourceKey(EMAIL)).toBe(contactSourceKey("DANA@example.com"));
  expect(loadContactSource("marcus@example.com", NOW)).toBeNull();
  expect(loadContactSource(EMAIL, NOW)).toBe(41);
});

test("a later pointer replaces an earlier one", () => {
  saveContactSource(EMAIL, 41, NOW);
  saveContactSource(EMAIL, 42, NOW);
  expect(loadContactSource(EMAIL, NOW)).toBe(42);
});

test("clearing removes it, and only this account's", () => {
  saveContactSource(EMAIL, 41, NOW);
  saveContactSource("marcus@example.com", 9, NOW);
  clearContactSource(EMAIL);
  expect(loadContactSource(EMAIL, NOW)).toBeNull();
  expect(loadContactSource("marcus@example.com", NOW)).toBe(9);
});

test("a pointer is kept for 7 days and ignored and removed after that", () => {
  saveContactSource(EMAIL, 41, NOW);
  expect(loadContactSource(EMAIL, new Date(NOW.getTime() + 7 * DAY))).toBe(41);
  expect(loadContactSource(EMAIL, new Date(NOW.getTime() + 7 * DAY + 1))).toBeNull();
  expect(localStorage.getItem(contactSourceKey(EMAIL))).toBeNull();
});

test("a saved time in the future is not trusted", () => {
  saveContactSource(EMAIL, 41, new Date(NOW.getTime() + DAY));
  expect(loadContactSource(EMAIL, NOW)).toBeNull();
  expect(localStorage.getItem(contactSourceKey(EMAIL))).toBeNull();
});

const bad: [string, unknown][] = [
  ["not JSON", "{oops"],
  ["JSON null", null],
  ["an array", []],
  ["another version", { version: 2, savedAt: NOW.toISOString(), bookingId: 41 }],
  ["no version", { savedAt: NOW.toISOString(), bookingId: 41 }],
  ["no id", { version: 1, savedAt: NOW.toISOString() }],
  ["an id of zero", { version: 1, savedAt: NOW.toISOString(), bookingId: 0 }],
  ["a negative id", { version: 1, savedAt: NOW.toISOString(), bookingId: -3 }],
  ["a fractional id", { version: 1, savedAt: NOW.toISOString(), bookingId: 4.5 }],
  ["an id as text", { version: 1, savedAt: NOW.toISOString(), bookingId: "41" }],
  ["an id too large to be exact", { version: 1, savedAt: NOW.toISOString(), bookingId: 1e300 }],
  ["no time", { version: 1, bookingId: 41 }],
  ["a time that is not a date", { version: 1, savedAt: "yesterday", bookingId: 41 }],
  ["a time that is a number", { version: 1, savedAt: 5, bookingId: 41 }],
];

test.each(bad)("a stored pointer with %s is ignored and removed", (_name, value) => {
  localStorage.setItem(
    contactSourceKey(EMAIL),
    typeof value === "string" ? value : JSON.stringify(value),
  );
  expect(loadContactSource(EMAIL, NOW)).toBeNull();
  expect(localStorage.getItem(contactSourceKey(EMAIL))).toBeNull();
});

// Case 4
test("when storage cannot be read or written nothing throws", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("full");
  });
  vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  expect(() => saveContactSource(EMAIL, 41, NOW)).not.toThrow();
  expect(loadContactSource(EMAIL, NOW)).toBeNull();
  expect(() => clearContactSource(EMAIL)).not.toThrow();
});
