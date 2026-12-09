// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { clearDraft, draftKey, isBlank, loadDraft, saveDraft } from "./draft";
import { emptyForm, emptyItem, type FormValues } from "./types";

// Built from local clock parts: the code compares dates in the machine's own time zone, so a fixed
// UTC offset here made this test pass in Central time and fail on GitHub's UTC machines.
const NOW = new Date(2026, 11, 5, 18, 0, 0);
const DAY = 24 * 60 * 60 * 1000;
const EMAIL = "dana@example.com";

function typed(): FormValues {
  const form = emptyForm();
  form.origin = {
    street: "100 Main St",
    city: "Allen",
    state: "TX",
    postalCode: "75002",
    locationType: "business_dock",
  };
  form.destination = {
    street: "200 Oak Ave",
    city: "Chicago",
    state: "IL",
    postalCode: "60601",
    locationType: "residential",
  };
  form.pickupDate = "2026-12-14";
  form.liftgate = true;
  form.items = [
    { ...emptyItem(1), weight: "400", length: "48", width: "40", height: "30", description: "Widgets" },
    { ...emptyItem(2), unitType: "crate", quantity: "2", freightClass: "100", stackable: true },
  ];
  return form;
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

test("a saved draft comes back with the same values, and the items get new keys", () => {
  saveDraft(EMAIL, { values: typed(), page1Done: true }, NOW);
  const back = loadDraft(EMAIL, NOW);
  expect(back).not.toBeNull();
  expect(back?.page1Done).toBe(true);
  expect(back?.values).toEqual(typed());
  expect(back?.values.items.map((i) => i.key)).toEqual([1, 2]);
});

test("page 1 counts as done only when it is still valid", () => {
  const values = typed();
  values.origin.postalCode = "7520"; // not a ZIP code
  saveDraft(EMAIL, { values, page1Done: true }, NOW);
  expect(loadDraft(EMAIL, NOW)?.page1Done).toBe(false);
  saveDraft(EMAIL, { values: typed(), page1Done: false }, NOW);
  expect(loadDraft(EMAIL, NOW)?.page1Done).toBe(false);
});

test("a form with nothing typed holds no draft, and saving one removes the old draft", () => {
  expect(isBlank(emptyForm())).toBe(true);
  expect(isBlank(typed())).toBe(false);
  saveDraft(EMAIL, { values: typed(), page1Done: false }, NOW);
  expect(localStorage.getItem(draftKey(EMAIL))).not.toBeNull();
  saveDraft(EMAIL, { values: emptyForm(), page1Done: false }, NOW);
  expect(localStorage.getItem(draftKey(EMAIL))).toBeNull();
});

test("the draft belongs to the account: another account sees nothing and keeps its own", () => {
  saveDraft(EMAIL, { values: typed(), page1Done: false }, NOW);
  expect(loadDraft("marcus@example.com", NOW)).toBeNull();
  expect(loadDraft(EMAIL, NOW)).not.toBeNull();
  expect(draftKey("Dana@Example.com")).toBe(draftKey(EMAIL)); // the account name is not case sensitive
  clearDraft("marcus@example.com");
  expect(loadDraft(EMAIL, NOW)).not.toBeNull();
  clearDraft(EMAIL);
  expect(loadDraft(EMAIL, NOW)).toBeNull();
});

test("a draft older than 7 days is ignored and removed; exactly 7 days is kept", () => {
  saveDraft(EMAIL, { values: typed(), page1Done: false }, new Date(NOW.getTime() - 7 * DAY));
  expect(loadDraft(EMAIL, NOW)).not.toBeNull();
  saveDraft(EMAIL, { values: typed(), page1Done: false }, new Date(NOW.getTime() - 7 * DAY - 1000));
  expect(loadDraft(EMAIL, NOW)).toBeNull();
  expect(localStorage.getItem(draftKey(EMAIL))).toBeNull();
});

test("a pickup date that has passed is blanked and the rest is kept; today is kept", () => {
  const values = typed();
  values.pickupDate = "2026-12-04";
  saveDraft(EMAIL, { values, page1Done: true }, NOW);
  const back = loadDraft(EMAIL, NOW);
  expect(back?.values.pickupDate).toBe("");
  expect(back?.values.origin.city).toBe("Allen");
  expect(back?.page1Done).toBe(false);
  values.pickupDate = "2026-12-05";
  saveDraft(EMAIL, { values, page1Done: true }, NOW);
  expect(loadDraft(EMAIL, NOW)?.values.pickupDate).toBe("2026-12-05");
});

function stored(): Record<string, unknown> {
  saveDraft(EMAIL, { values: typed(), page1Done: true }, NOW);
  return JSON.parse(localStorage.getItem(draftKey(EMAIL)) ?? "null");
}
function put(value: unknown) {
  localStorage.setItem(draftKey(EMAIL), typeof value === "string" ? value : JSON.stringify(value));
}
const edit = (change: (draft: any) => void) => {
  const draft = stored() as any;
  change(draft);
  put(draft);
};

test("anything that does not look right is ignored and removed, without an error", () => {
  const bad: [string, () => void][] = [
    ["not JSON", () => put("{oops")],
    ["not an object", () => put([1, 2])],
    ["another version", () => edit((d) => (d.version = 2))],
    ["no save time", () => edit((d) => delete d.savedAt)],
    ["a save time that is not a date", () => edit((d) => (d.savedAt = "yesterday"))],
    ["a save time in the future", () => edit((d) => (d.savedAt = "2027-01-01T00:00:00Z"))],
    ["a number where text belongs", () => edit((d) => (d.values.origin.city = 5))],
    ["an unknown location type", () => edit((d) => (d.values.origin.locationType = "moon"))],
    ["an unknown unit type", () => edit((d) => (d.values.items[0].unitType = "barrel"))],
    ["an unknown class", () => edit((d) => (d.values.items[0].freightClass = "99"))],
    ["a pickup date that is not a date", () => edit((d) => (d.values.pickupDate = "soon"))],
    ["a flag that is not true or false", () => edit((d) => (d.values.liftgate = "yes"))],
    ["page 1 flag that is not true or false", () => edit((d) => (d.page1Done = 1))],
    ["no items", () => edit((d) => (d.values.items = []))],
    ["too many items", () => edit((d) => (d.values.items = Array(51).fill(d.values.items[0])))],
    ["text over 500 characters", () => edit((d) => (d.values.items[0].description = "x".repeat(501)))],
    ["a missing address", () => edit((d) => delete d.values.destination)],
  ];
  for (const [name, make] of bad) {
    localStorage.clear();
    make();
    expect(loadDraft(EMAIL, NOW), name).toBeNull();
    expect(localStorage.getItem(draftKey(EMAIL)), `${name} (removed)`).toBeNull();
  }
});

test("exactly 50 items and exactly 500 characters are accepted", () => {
  edit((d) => {
    d.values.items = Array(50).fill(d.values.items[0]);
    d.values.items[0] = { ...d.values.items[0], description: "x".repeat(500) };
  });
  expect(loadDraft(EMAIL, NOW)?.values.items.length).toBe(50);
});

test("when storage cannot be used nothing throws and there is simply no draft", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("full");
  });
  vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  expect(() => saveDraft(EMAIL, { values: typed(), page1Done: false }, NOW)).not.toThrow();
  expect(loadDraft(EMAIL, NOW)).toBeNull();
  expect(() => clearDraft(EMAIL)).not.toThrow();
});
