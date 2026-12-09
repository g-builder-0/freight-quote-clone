import { fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { vi } from "vitest";
import App from "../App";
import {
  classPreviewExample,
  fakeApi,
  json,
  limitsBody,
  pricePreviewExample,
  type Handler,
} from "./fakeApi";

export const LIMITS = "GET /api/limits/";
export const PICKUP_DATES = "GET /api/pickup-dates/";
export const CLASS_PREVIEW = "POST /api/class-preview/";
export const PRICE_PREVIEW = "POST /api/price-preview/";
export const CREATE = "POST /api/quote-requests/";
export const QUOTES = "POST /api/quote-requests/7/quotes/";

// The known-good request sample from quotes/tests/test_api.py (pickup date as in that test).
export const SAMPLE_BODY = {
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

export function routes(extra: Record<string, Handler> = {}) {
  return {
    [LIMITS]: () => json(limitsBody),
    // Slice 20: the next two valid pickup dates (Wed Dec 2 and Thu Dec 3, 2026).
    [PICKUP_DATES]: () => json({ dates: ["2026-12-02", "2026-12-03"] }),
    [CLASS_PREVIEW]: () => json(classPreviewExample),
    [PRICE_PREVIEW]: () => json(pricePreviewExample),
    [CREATE]: () => json({ id: 7 }, 201),
    [QUOTES]: () => json({ quotes: [] }, 201),
    ...extra,
  };
}

export function setup(extra: Record<string, Handler> = {}, entries = ["/"]) {
  const api = fakeApi(routes(extra));
  vi.stubGlobal("fetch", vi.fn(api.fetch));
  const router = createMemoryRouter([{ path: "*", element: <App /> }], {
    initialEntries: entries,
  });
  render(<RouterProvider router={router} />);
  return { api, router };
}

export function type(scope: HTMLElement, label: string, value: string) {
  fireEvent.change(within(scope).getByLabelText(label), { target: { value } });
}

export async function group(name: string) {
  return await screen.findByRole("group", { name });
}

export async function fillPage1() {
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

export async function goToPage2() {
  await fillPage1();
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  await group("Item 1");
}

export async function fillItem(item: HTMLElement, v: Record<string, string>) {
  for (const [label, value] of Object.entries(v)) type(item, label, value);
}

export async function fillSampleItem() {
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

