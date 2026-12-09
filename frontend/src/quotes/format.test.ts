// Slice 20: how a quote's expiry is written (docs/slices/slice_20_everyday_ui_touches.md, case 8).
// Every date here is built from local clock parts, so the test means the same in any time zone.
import { expect, test } from "vitest";
import { expiryShort } from "./format";

// A moment on the shipper's own clock, as the text the API sends (an instant).
const at = (year: number, month: number, day: number, hour = 12, minute = 0) =>
  new Date(year, month - 1, day, hour, minute).toISOString();
const NOW = new Date(2026, 10, 12, 9, 0); // Thu Nov 12 2026, 9:00 AM

test("the same day is 'Expires today', whatever the hour", () => {
  expect(expiryShort(at(2026, 11, 12, 17, 30), NOW)).toBe("Expires today");
  expect(expiryShort(at(2026, 11, 12, 23, 59), NOW)).toBe("Expires today");
});

test("the next calendar day is 'Expires tomorrow', even a few hours away", () => {
  expect(expiryShort(at(2026, 11, 13, 9, 0), NOW)).toBe("Expires tomorrow");
  expect(expiryShort(at(2026, 11, 13, 0, 5), new Date(2026, 10, 12, 23, 50))).toBe(
    "Expires tomorrow",
  );
});

test("two or more days away is 'Expires in N days', counted in calendar days", () => {
  expect(expiryShort(at(2026, 11, 14, 0, 5), NOW)).toBe("Expires in 2 days"); // 15 hours, 2 days
  expect(expiryShort(at(2026, 11, 14, 23, 0), NOW)).toBe("Expires in 2 days");
  expect(expiryShort(at(2026, 11, 19, 14, 41), NOW)).toBe("Expires in 7 days");
});

test("a month end and a year end do not change the count", () => {
  expect(expiryShort(at(2026, 12, 2, 12), new Date(2026, 10, 29, 9, 0))).toBe("Expires in 3 days");
  expect(expiryShort(at(2027, 1, 2, 12), new Date(2026, 11, 31, 9, 0))).toBe("Expires in 2 days");
});

test("a daylight-saving change between the two days does not change the count", () => {
  // US clocks go back on Nov 1 2026 and forward on Mar 8 2026; in a zone without them it is a plain count.
  expect(expiryShort(at(2026, 11, 2, 6, 0), new Date(2026, 9, 31, 20, 0))).toBe("Expires in 2 days");
  expect(expiryShort(at(2026, 3, 9, 6, 0), new Date(2026, 2, 7, 20, 0))).toBe("Expires in 2 days");
});

test("a day that has already passed is 'Expired' with its date", () => {
  expect(expiryShort(at(2026, 11, 10, 12), NOW)).toBe("Expired Nov 10");
});
