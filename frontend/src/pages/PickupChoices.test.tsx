// @vitest-environment jsdom
// Slice 20: one-click pickup dates on page 1 (docs/slices/slice_20_everyday_ui_touches.md, cases
// 10 to 13). The dates come from the API; the page works out none of them.
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { json } from "../test/fakeApi";
import {
  CREATE,
  fillPage1,
  fillSampleItem,
  group,
  PICKUP_DATES,
  setup,
} from "../test/formHelpers";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const DATES = { dates: ["2026-12-02", "2026-12-03"] };
const box = () => screen.getByLabelText("Pickup date") as HTMLInputElement;
const first = () => screen.findByRole("button", { name: "Next business day: Wed Dec 2" });
const second = () => screen.findByRole("button", { name: "Thu Dec 3" });

// 10
test("two buttons appear with the dates the API gave, the first called Next business day", async () => {
  const { api } = setup({ [PICKUP_DATES]: () => json(DATES) });
  const choices = await screen.findByRole("group", { name: "Quick pickup dates" });
  expect(choices.querySelectorAll("button").length).toBe(2);
  await first();
  await second();
  expect(api.count(PICKUP_DATES)).toBe(1);
});

// 11
test("pressing a button fills the box and shows pressed; the other moves it; typing clears it", async () => {
  setup({ [PICKUP_DATES]: () => json(DATES) });
  const a = await first();
  const b = await second();
  expect(a.getAttribute("aria-pressed")).toBe("false");

  fireEvent.click(a);
  expect(box().value).toBe("2026-12-02");
  expect(a.getAttribute("aria-pressed")).toBe("true");
  expect(b.getAttribute("aria-pressed")).toBe("false");

  fireEvent.click(b);
  expect(box().value).toBe("2026-12-03");
  expect(a.getAttribute("aria-pressed")).toBe("false");
  expect(b.getAttribute("aria-pressed")).toBe("true");

  fireEvent.change(box(), { target: { value: "2026-12-10" } });
  expect(a.getAttribute("aria-pressed")).toBe("false");
  expect(b.getAttribute("aria-pressed")).toBe("false");
});

test("pressing a button removes the 'Choose a pickup date.' message", async () => {
  setup({ [PICKUP_DATES]: () => json(DATES) });
  await group("Pickup location");
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(screen.getByText("Choose a pickup date.")).toBeTruthy();
  fireEvent.click(await first());
  expect(screen.queryByText("Choose a pickup date.")).toBeNull();
});

// 12
test("if the dates cannot be read there are no buttons and the form still works", async () => {
  for (const failing of [
    () => json({ detail: "Server error." }, 500),
    () => {
      throw new Error("offline");
    },
  ]) {
    const { api } = setup({ [PICKUP_DATES]: failing });
    await group("Pickup location");
    await waitFor(() => expect(api.count(PICKUP_DATES)).toBe(1));
    expect(screen.queryByRole("group", { name: "Quick pickup dates" })).toBeNull();
    fireEvent.change(box(), { target: { value: "2026-12-09" } });
    expect(box().value).toBe("2026-12-09");
    cleanup();
    vi.unstubAllGlobals();
  }
});

// 13
test("the date chosen with a button is the date sent with the quote request", async () => {
  const { api } = setup({ [PICKUP_DATES]: () => json(DATES) });
  await fillPage1(); // types 2026-11-16 into the box
  fireEvent.click(await second());
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  await group("Item 1");
  await fillSampleItem();
  fireEvent.click(screen.getByRole("button", { name: "Get quotes" }));
  await waitFor(() => expect(api.count(CREATE)).toBe(1));
  expect(api.last(CREATE)?.pickup_date).toBe("2026-12-03");
});
