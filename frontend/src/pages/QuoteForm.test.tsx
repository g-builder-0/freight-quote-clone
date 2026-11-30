// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, expect, test, vi } from "vitest";
import App from "../App";
import {
  classPreviewExample,
  fakeApi,
  json,
  limitsBody,
  pricePreviewExample,
  type Handler,
} from "../test/fakeApi";

const LIMITS = "GET /api/limits/";
const CLASS_PREVIEW = "POST /api/class-preview/";
const PRICE_PREVIEW = "POST /api/price-preview/";
const CREATE = "POST /api/quote-requests/";
const QUOTES = "POST /api/quote-requests/7/quotes/";

// The known-good request sample from quotes/tests/test_api.py (pickup date as in that test).
const SAMPLE_BODY = {
  origin_street: "100 Main St",
  origin_city: "Allen",
  origin_state: "TX",
  origin_postal_code: "75002",
  origin_location_type: "business_dock",
  destination_street: "200 Oak Ave",
  destination_city: "Chicago",
  destination_state: "IL",
  destination_postal_code: "60601-1234",
  destination_location_type: "residential",
  pickup_date: "2026-11-16",
  handling_units: [
    {
      unit_type: "pallet",
      quantity: 1,
      length_in: 60,
      width_in: 40,
      height_in: 30,
      weight_lb: 400,
      stackable: true,
      commodity_description: "Boxed widgets",
    },
  ],
};

function routes(extra: Record<string, Handler> = {}) {
  return {
    [LIMITS]: () => json(limitsBody),
    [CLASS_PREVIEW]: () => json(classPreviewExample),
    [PRICE_PREVIEW]: () => json(pricePreviewExample),
    [CREATE]: () => json({ id: 7 }, 201),
    [QUOTES]: () => json({ quotes: [] }, 201),
    ...extra,
  };
}

function setup(extra: Record<string, Handler> = {}, entries = ["/"]) {
  const api = fakeApi(routes(extra));
  vi.stubGlobal("fetch", vi.fn(api.fetch));
  const router = createMemoryRouter([{ path: "*", element: <App /> }], {
    initialEntries: entries,
  });
  render(<RouterProvider router={router} />);
  return { api, router };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function type(scope: HTMLElement, label: string, value: string) {
  fireEvent.change(within(scope).getByLabelText(label), { target: { value } });
}

async function group(name: string) {
  return await screen.findByRole("group", { name });
}

async function fillPage1() {
  const pickup = await group("Pickup location");
  type(pickup, "Street address", "100 Main St");
  type(pickup, "City", "Allen");
  type(pickup, "State", "TX");
  type(pickup, "ZIP code", "75002");
  fireEvent.click(
    within(await group("Pickup location type")).getByLabelText("Business with a loading dock"),
  );
  const delivery = await group("Delivery location");
  type(delivery, "Street address", "200 Oak Ave");
  type(delivery, "City", "Chicago");
  type(delivery, "State", "IL");
  type(delivery, "ZIP code", "60601-1234");
  fireEvent.click(within(await group("Delivery location type")).getByLabelText("Residential"));
  fireEvent.change(screen.getByLabelText("Pickup date"), { target: { value: "2026-11-16" } });
}

async function goToPage2() {
  await fillPage1();
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  await group("Item 1");
}

async function fillItem(item: HTMLElement, v: Record<string, string>) {
  for (const [label, value] of Object.entries(v)) type(item, label, value);
}

async function fillSampleItem() {
  const item = await group("Item 1");
  await fillItem(item, {
    Weight: "400",
    Length: "60",
    Width: "40",
    Height: "30",
    Description: "Boxed widgets",
  });
  fireEvent.click(within(item).getByLabelText("Stackable"));
  return item;
}

// 1
test("page 1 moves to page 2; Back and the browser back button keep every value", async () => {
  const { router } = setup();
  await goToPage2();
  expect(router.state.location.pathname).toBe("/items");

  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  const pickup = await group("Pickup location");
  expect((within(pickup).getByLabelText("City") as HTMLInputElement).value).toBe("Allen");
  expect((screen.getByLabelText("Pickup date") as HTMLInputElement).value).toBe("2026-11-16");

  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  await group("Item 1");
  await act(async () => {
    await router.navigate(-1);
  });
  const again = await group("Pickup location");
  expect((within(again).getByLabelText("City") as HTMLInputElement).value).toBe("Allen");
  expect(
    (within(await group("Delivery location type")).getByLabelText("Residential") as HTMLInputElement)
      .checked,
  ).toBe(true);
});

// 2
test("page 1 problems block Next and are shown beside the field", async () => {
  const { router } = setup();
  await group("Pickup location");
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(router.state.location.pathname).toBe("/");
  expect(screen.getAllByText("Enter a street address.").length).toBe(2);
  expect(screen.getAllByText("Choose a state.").length).toBe(2);
  expect(screen.getAllByText("Choose what kind of place this is.").length).toBe(2);
  expect(screen.getByText("Choose a pickup date.")).toBeTruthy();

  const pickup = await group("Pickup location");
  const zip = within(pickup).getByLabelText("ZIP code");
  fireEvent.change(zip, { target: { value: "7520" } });
  fireEvent.blur(zip);
  expect(within(pickup).getByText(/5-digit ZIP code/)).toBeTruthy();
});

// 3
test("items: one at the start, add and remove, and the last item has no Remove", async () => {
  setup();
  await goToPage2();
  expect(screen.queryByRole("button", { name: /Remove/ })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Add another item" }));
  const second = await group("Item 2");
  expect(second).toBeTruthy();
  expect(screen.getByRole("button", { name: "Remove item 2" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Remove item 1" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Remove item 2" }));
  expect(screen.queryByRole("group", { name: "Item 2" })).toBeNull();
});

// 4
test("class preview: shows density and the suggested class, once after a pause", async () => {
  const { api } = setup();
  await goToPage2();
  const item = await group("Item 1");
  await fillItem(item, { Weight: "500", Length: "48", Width: "40" });
  expect(api.count(CLASS_PREVIEW)).toBe(0);
  await fillItem(item, { Height: "48" });
  // Quick edits, each well inside the pause: only the last one may reach the API.
  await fillItem(item, { Weight: "501" });
  await new Promise((resolve) => setTimeout(resolve, 50));
  await fillItem(item, { Weight: "502" });
  await new Promise((resolve) => setTimeout(resolve, 50));
  await fillItem(item, { Weight: "500" });
  await within(item).findByText("Density: 9.38", {}, { timeout: 2000 });
  expect(within(item).getByRole("option", { name: "Suggested: 100" })).toBeTruthy();
  expect(api.count(CLASS_PREVIEW)).toBe(1);
  expect(api.last(CLASS_PREVIEW)).toEqual({
    weight_lb: 500,
    length_in: 48,
    width_in: 40,
    height_in: 48,
  });
});

test("class preview: a failed call shows nothing technical and the form still works", async () => {
  setup({ [CLASS_PREVIEW]: () => json({ detail: "boom 500" }, 500) });
  await goToPage2();
  const item = await group("Item 1");
  await fillItem(item, { Weight: "500", Length: "48", Width: "40", Height: "48" });
  await waitFor(() => expect(within(item).getByText(/could not suggest a class/i)).toBeTruthy(), {
    timeout: 2000,
  });
  expect(document.body.textContent).not.toMatch(/boom|500 /);
  expect((screen.getByRole("button", { name: "Get quotes" }) as HTMLButtonElement).disabled).toBe(
    false,
  );
});

// 5
test("price preview: one row per carrier with the note; incomplete input shows the quiet line", async () => {
  const { api } = setup();
  await goToPage2();
  expect(screen.getByText("Your estimate will appear here once the item is filled in.")).toBeTruthy();
  expect(api.count(PRICE_PREVIEW)).toBe(0);

  const item = await group("Item 1");
  await fillItem(item, { Weight: "200", Length: "48", Width: "40", Height: "40" });
  const panel = await screen.findByRole("region", { name: "Your estimate" }, { timeout: 2000 });
  await within(panel).findByText("Cheap and Slow", {}, { timeout: 2000 });
  expect(within(panel).getByText("$188.16")).toBeTruthy();
  expect(within(panel).getByText("$221.76")).toBeTruthy();
  expect(within(panel).getByText("$264.60")).toBeTruthy();
  expect(within(panel).getByText("2 days")).toBeTruthy();
  expect(within(panel).getAllByText("1 day").length).toBe(2);
  expect(within(panel).getByText(pricePreviewExample.note)).toBeTruthy();
  expect(api.count(PRICE_PREVIEW)).toBe(1);
  expect(api.last(PRICE_PREVIEW)).toEqual({
    origin_postal_code: "75002",
    origin_location_type: "business_dock",
    destination_postal_code: "60601-1234",
    destination_location_type: "residential",
    handling_units: [{ quantity: 1, length_in: 48, width_in: 40, height_in: 40, weight_lb: 200 }],
  });
});

test("price preview: a 503 shows a plain message and the form still works", async () => {
  setup({ [PRICE_PREVIEW]: () => json({ detail: "There is no current tariff version." }, 503) });
  await goToPage2();
  const item = await group("Item 1");
  await fillItem(item, { Weight: "200", Length: "48", Width: "40", Height: "40" });
  await screen.findByText(/could not work out an estimate/i, {}, { timeout: 2000 });
  expect(document.body.textContent).not.toMatch(/tariff|no current/i);
  expect((screen.getByRole("button", { name: "Get quotes" }) as HTMLButtonElement).disabled).toBe(
    false,
  );
});

// 6
test("submit: sends the known-good body, then creates quotes once, then moves on", async () => {
  let release: (r: Response) => void = () => {};
  const waiting = new Promise<Response>((resolve) => (release = resolve));
  const { api, router } = setup({ [QUOTES]: () => waiting });
  await goToPage2();
  await fillSampleItem();
  fireEvent.click(screen.getByRole("button", { name: "Get quotes" }));
  await screen.findByText("Getting your quotes");
  expect(api.last(CREATE)).toEqual(SAMPLE_BODY);
  release(json({ quotes: [] }, 201));
  await waitFor(() => expect(router.state.location.pathname).toBe("/requests/7/quotes"));
  expect(api.count(CREATE)).toBe(1);
  expect(api.count(QUOTES)).toBe(1);
});

test("submit: a double click sends exactly one create request", async () => {
  const { api } = setup();
  await goToPage2();
  await fillSampleItem();
  const button = screen.getByRole("button", { name: "Get quotes" });
  fireEvent.click(button);
  fireEvent.click(button);
  // Pressing Enter in a field submits the form even while the button is disabled.
  fireEvent.submit(button.closest("form") as HTMLFormElement);
  fireEvent.submit(button.closest("form") as HTMLFormElement);
  await screen.findByText("Getting your quotes");
  await waitFor(() => expect(api.count(QUOTES)).toBe(1));
  expect(api.count(CREATE)).toBe(1);
});

test("submit: problems on page 2 block the call and are shown beside the field", async () => {
  const { api } = setup();
  await goToPage2();
  fireEvent.click(screen.getByRole("button", { name: "Get quotes" }));
  expect(screen.getByText(/Enter a weight from 1 to 4000 lb\./)).toBeTruthy();
  expect(screen.getByText("Describe what you are shipping.")).toBeTruthy();
  expect(api.count(CREATE)).toBe(0);
});

test("messages use the limits the API returned, not copies", async () => {
  setup({
    [LIMITS]: () =>
      json({ ...limitsBody, unit: { ...limitsBody.unit, weight_lb: { min: 3, max: 777 } } }),
  });
  await goToPage2();
  const item = await group("Item 1");
  const weight = within(item).getByLabelText("Weight");
  fireEvent.change(weight, { target: { value: "800" } });
  fireEvent.blur(weight);
  expect(within(item).getByText("Enter a weight from 3 to 777 lb.")).toBeTruthy();
});

// 7
test("a 400 on the pickup date returns to page 1 with the message and everything kept", async () => {
  const { router } = setup({
    [CREATE]: () => json({ pickup_date: ["Pickup date must be after today."] }, 400),
  });
  await goToPage2();
  await fillSampleItem();
  fireEvent.click(screen.getByRole("button", { name: "Get quotes" }));
  await screen.findByText("Choose a pickup date after today.");
  expect(router.state.location.pathname).toBe("/");
  const pickup = await group("Pickup location");
  expect((within(pickup).getByLabelText("City") as HTMLInputElement).value).toBe("Allen");
  expect(document.body.textContent).not.toMatch(/must be after today/);
});

test("a 400 on an item shows the friendly message beside that item's field", async () => {
  setup({
    [CREATE]: () =>
      json({ handling_units: [{ weight_lb: ["Ensure this value is less than or equal to 4000."] }] }, 400),
  });
  await goToPage2();
  await fillSampleItem();
  fireEvent.click(screen.getByRole("button", { name: "Get quotes" }));
  const item = await group("Item 1");
  await within(item).findByText(/Enter a weight from 1 to 4000 lb\./);
});

// 8
test("quotes step fails: plain message, and the retry repeats only the quotes call", async () => {
  let attempts = 0;
  const { api, router } = setup({
    [QUOTES]: () => {
      attempts += 1;
      return attempts === 1 ? json({ detail: "There is no current tariff version." }, 503) : json({ quotes: [] }, 201);
    },
  });
  await goToPage2();
  await fillSampleItem();
  fireEvent.click(screen.getByRole("button", { name: "Get quotes" }));
  await screen.findByText("We could not get your quotes right now. Please try again.");
  expect(document.body.textContent).not.toMatch(/tariff|no current/i);
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/requests/7/quotes"));
  expect(api.count(CREATE)).toBe(1);
  expect(api.count(QUOTES)).toBe(2);
});

// 9
test("reloading on /items lands on page 1 with a plain message", async () => {
  const { router } = setup({}, ["/items"]);
  await screen.findByText(
    "Your details were lost when the page reloaded. Please fill in the form again.",
  );
  expect(router.state.location.pathname).toBe("/");
});

// 10
test("the class is sent only when the shipper changes it", async () => {
  const { api } = setup();
  await goToPage2();
  const item = await fillSampleItem();
  await within(item).findByRole("option", { name: "Suggested: 100" }, { timeout: 2000 });
  fireEvent.change(within(item).getByLabelText("Freight class"), { target: { value: "125" } });
  fireEvent.click(screen.getByRole("button", { name: "Get quotes" }));
  await waitFor(() => expect(api.count(CREATE)).toBe(1));
  const units = api.last(CREATE)?.handling_units as Record<string, unknown>[];
  expect(units[0].freight_class).toBe("125");
});

// 12
test("every field has a label and each radio group has a name", async () => {
  setup();
  await group("Pickup location");
  for (const field of Array.from(document.querySelectorAll<HTMLInputElement>("input, select"))) {
    expect(field.labels?.length ?? 0, field.outerHTML).toBeGreaterThan(0);
  }
  expect(screen.getAllByRole("group", { name: /location type$/ }).length).toBe(2);
  for (const radio of screen.getAllByRole("radio")) {
    expect(radio.closest("fieldset")?.querySelector("legend")?.textContent).toBeTruthy();
  }
});
