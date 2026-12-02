// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, expect, test, vi } from "vitest";
import App from "../App";
import { fakeApi, json, limitsBody } from "../test/fakeApi";

// The wording Graham approved on 2026-11-30 ("i approve all 6"); see
// docs/slices/slice_05_screen_1_quote_form.md. A change here needs his approval.
const APPROVED: Record<string, string> = {
  "Location type":
    "Tell us what kind of place this is. A residential address, a limited-access site, or a construction site adds a fee, which you'll see in your estimate. A business with a loading dock adds none.",
  Liftgate:
    "A liftgate is a lift on the back of the truck that lowers your freight to the ground. Choose it if the location has no loading dock. It adds a fee, which you'll see in your estimate.",
  Appointment:
    "Choose this if the receiver needs the carrier to arrange a delivery time with them first. It adds a fee, shown in your estimate. You'll be asked for the receiver's phone number when you book, so the carrier can set it up.",
  "Freight class":
    "Freight class is a standard number carriers use to price freight. We suggest one from your item's weight and size. Change it only if you know your freight belongs in a different class.",
  Stackable:
    "Check this if other freight can safely be placed on top of this item. It appears on your bill of lading and does not change your price.",
  "Estimate details":
    "This shows what makes up each estimate: the line-haul charge, fuel, and any extras like liftgate or residential delivery. It's an estimate only. Your final price is set when you request quotes.",
};

function setup() {
  const api = fakeApi({
    "GET /api/limits/": () => json(limitsBody),
    "POST /api/class-preview/": () => json({ density: "9.38", suggested_class: "100" }),
    "POST /api/price-preview/": () =>
      json({
        note: "Estimate only. Your final price is set when you request quotes.",
        prices: [
          {
            carrier: { code: "cheap", name: "Cheap and Slow" },
            total: "188.16",
            transit_days: 2,
            line_items: [{ kind: "line_haul", description: "Line haul", amount: "100.00" }],
          },
        ],
      }),
  });
  vi.stubGlobal("fetch", vi.fn(api.fetch));
  const router = createMemoryRouter([{ path: "*", element: <App /> }], { initialEntries: ["/"] });
  render(<RouterProvider router={router} />);
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function openAndRead(button: HTMLElement): Promise<string> {
  fireEvent.click(button);
  const dialog = await screen.findByRole("dialog");
  return within(dialog).getByText(/\S/, { selector: "p" }).textContent ?? "";
}

test("the page 1 pop-ups show exactly the approved wording", async () => {
  setup();
  await screen.findByRole("group", { name: "Pickup location" });
  const locationHelp = screen.getAllByRole("button", { name: "Help: Location type" });
  expect(locationHelp.length).toBe(2);
  for (const button of locationHelp) {
    expect(await openAndRead(button)).toBe(APPROVED["Location type"]);
    fireEvent.keyDown(button, { key: "Escape" });
  }
  for (const topic of ["Liftgate", "Appointment"]) {
    const button = screen.getByRole("button", { name: `Help: ${topic}` });
    expect(await openAndRead(button)).toBe(APPROVED[topic]);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  }
});

test("the page 2 pop-ups show exactly the approved wording", async () => {
  setup();
  // Fill page 1 just enough to pass.
  const fill = (scope: HTMLElement, label: string, value: string) =>
    fireEvent.change(within(scope).getByLabelText(label), { target: { value } });
  const pickup = await screen.findByRole("group", { name: "Pickup location" });
  const delivery = screen.getByRole("group", { name: "Delivery location" });
  for (const [scope, zip, state] of [
    [pickup, "75002", "TX"],
    [delivery, "60601", "IL"],
  ] as const) {
    fill(scope, "Street address", "1 Test St");
    fill(scope, "City", "Testville");
    fill(scope, "State", state);
    fill(scope, "ZIP code", zip);
  }
  for (const name of ["Pickup location type", "Delivery location type"]) {
    fireEvent.click(within(screen.getByRole("group", { name })).getByLabelText("Residential"));
  }
  fireEvent.change(screen.getByLabelText("Pickup date"), { target: { value: "2026-11-16" } });
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  const item = await screen.findByRole("group", { name: "Item 1" });
  for (const topic of ["Freight class", "Stackable"]) {
    const button = within(item).getByRole("button", { name: `Help: ${topic}` });
    expect(await openAndRead(button)).toBe(APPROVED[topic]);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  }
  for (const [label, value] of [
    ["Weight", "200"],
    ["Length", "48"],
    ["Width", "40"],
    ["Height", "40"],
  ]) {
    fill(item, label, value);
  }
  const estimate = await screen.findByRole("region", { name: "Your estimate" }, { timeout: 2000 });
  await within(estimate).findByText("Cheap and Slow", {}, { timeout: 2000 });
  const button = within(estimate).getByRole("button", { name: "Help: Estimate details" });
  expect(await openAndRead(button)).toBe(APPROVED["Estimate details"]);
});

test("a pop-up opens from the keyboard, closes with Escape and returns focus", async () => {
  setup();
  await screen.findByRole("group", { name: "Pickup location" });
  const button = screen.getByRole("button", { name: "Help: Liftgate" });
  button.focus();
  expect(button.getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(button); // a keyboard Enter or Space on a button fires click
  const dialog = await screen.findByRole("dialog");
  expect(button.getAttribute("aria-expanded")).toBe("true");
  expect(dialog.contains(document.activeElement)).toBe(true);
  fireEvent.keyDown(dialog, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(button);
});

// Slice 6, case 1: the box belongs to its own icon, so CSS can place it directly under it.
test("a pop-up opens inside its own icon's wrapper, not as a separate page-level box", async () => {
  setup();
  await screen.findByRole("group", { name: "Pickup location" });
  const button = screen.getByRole("button", { name: "Help: Liftgate" });
  fireEvent.click(button);
  const dialog = await screen.findByRole("dialog");
  expect(dialog.parentElement).toBe(button.parentElement);
  expect(button.parentElement?.classList.contains("help")).toBe(true);
});
