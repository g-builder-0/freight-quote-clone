// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, expect, test, vi } from "vitest";
import App from "../App";
import { contactSourceKey, loadContactSource, saveContactSource } from "../booking/contactSource";
import { draftKey, loadDraft, saveDraft } from "../form/draft";
import { emptyForm } from "../form/types";
import { fakeApi, json, limitsBody, SHIPPER, type Handler } from "../test/fakeApi";
import { classPreviewExample, pricePreviewExample } from "../test/fakeApi";
import { SAMPLE_SAVED_REQUEST } from "../test/quoteData";
import { group } from "../test/formHelpers";

process.env.TZ = "America/Chicago";

// Cases 9 to 12 of docs/slices/slice_11_keep_draft_and_book_again.md.
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const LIST = "GET /api/bookings/";
const REQUEST = "GET /api/quote-requests/107/";

function row(id: number, overrides: Record<string, unknown> = {}) {
  return {
    id,
    booking_number: `BK-${String(id).padStart(6, "0")}`,
    status: "delivered",
    carrier: { code: "mid", name: "Mid-Range Freight" },
    confirmation_total: "384.00",
    booked_at: "2026-11-25T15:30:00Z",
    quote_request: id + 100,
    pickup_date: "2026-11-30",
    origin: { city: "Allen", state: "TX" },
    destination: { city: "Chicago", state: "IL" },
    items: [{ unit_type: "pallet", quantity: 1, weight_lb: 1000 }],
    ...overrides,
  };
}

const original = {
  ...SAMPLE_SAVED_REQUEST,
  id: 107,
  pickup_date: "2099-01-05", // still ahead: Book again blanks it all the same
  liftgate_requested: true,
  appointment_requested: true,
  handling_units: [
    { ...SAMPLE_SAVED_REQUEST.handling_units[0], freight_class: "125", quantity: 3 },
    { ...SAMPLE_SAVED_REQUEST.handling_units[0], id: 22, unit_type: "crate", stackable: false },
  ],
};

function open(extra: Record<string, Handler> = {}, rows = [row(7), row(8, { status: "cancelled" })]) {
  const api = fakeApi({
    "GET /api/limits/": () => json(limitsBody),
    "POST /api/class-preview/": () => json(classPreviewExample),
    "POST /api/price-preview/": () => json(pricePreviewExample),
    [LIST]: () => json({ count: rows.length, next: null, previous: null, results: rows }),
    [REQUEST]: () => json(original),
    ...extra,
  });
  vi.stubGlobal("fetch", vi.fn(api.fetch));
  const router = createMemoryRouter([{ path: "*", element: <App /> }], {
    initialEntries: ["/shipments"],
  });
  render(<RouterProvider router={router} />);
  return { api, router };
}

const button = (number: string) => screen.findByRole("button", { name: `Book again: ${number}` });
const city = async () =>
  (within(await group("Pickup location")).getByLabelText("City") as HTMLInputElement).value;

// Case 12
test("every row has its own Book again button, beside the link and not inside it", async () => {
  open();
  const first = await button("BK-000007");
  await button("BK-000008"); // a cancelled shipment too
  expect(first.closest("a")).toBeNull();
  const link = screen.getByRole("link", { name: /BK-000007/ });
  expect(link.closest("li")).toBe(first.closest("li"));
});

// Case 9
test("Book again copies the route, extras and items, leaves the pickup date blank and says why", async () => {
  const { api, router } = open();
  fireEvent.click(await button("BK-000007"));
  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  expect(api.count(REQUEST)).toBe(1);

  expect(await city()).toBe("Allen");
  const delivery = await group("Delivery location");
  expect((within(delivery).getByLabelText("City") as HTMLInputElement).value).toBe("Chicago");
  expect((within(delivery).getByLabelText("ZIP code") as HTMLInputElement).value).toBe("60601-1234");
  expect((screen.getByLabelText("Pickup date") as HTMLInputElement).value).toBe("");
  expect((screen.getByLabelText("Liftgate") as HTMLInputElement).checked).toBe(true);
  expect((screen.getByLabelText("Appointment") as HTMLInputElement).checked).toBe(true);
  expect(
    screen.getByText("We copied the route and items from BK-000007. Choose a new pickup date."),
  ).toBeTruthy();
  expect(screen.queryByText("We kept the details you were typing.")).toBeNull();

  expect(JSON.parse(localStorage.getItem(draftKey(SHIPPER)) ?? "null").page1Done).toBe(false);
  const draft = loadDraft(SHIPPER, new Date());
  expect(draft?.page1Done).toBe(false);
  expect(draft?.values.pickupDate).toBe("");
  expect(draft?.values.items.map((i) => [i.unitType, i.quantity, i.freightClass, i.stackable])).toEqual([
    ["pallet", "3", "125", true],
    ["crate", "1", "", false],
  ]);
});

test("after Book again, Next asks for the date, and then the items page has the copied items", async () => {
  const { router } = open();
  fireEvent.click(await button("BK-000007"));
  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  await city();
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(await screen.findByText("Choose a pickup date.")).toBeTruthy();
  expect(router.state.location.pathname).toBe("/");
  fireEvent.change(screen.getByLabelText("Pickup date"), { target: { value: "2099-01-05" } });
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  const one = await group("Item 1");
  expect((within(one).getByLabelText("Quantity") as HTMLInputElement).value).toBe("3");
  expect(await group("Item 2")).toBeTruthy();
});

test("the copied-from note goes away on reload (the draft is then just a kept draft)", async () => {
  const { router } = open();
  fireEvent.click(await button("BK-000007"));
  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  expect(await screen.findByText(/We copied the route and items from BK-000007/)).toBeTruthy();
  // The page removes the navigation state in an effect after it shows the note.
  await waitFor(() => expect(router.state.location.state).toBeNull());
});

// Case 11
test("Book again replaces a draft that was being typed", async () => {
  const typed = emptyForm();
  typed.origin.city = "Reno";
  saveDraft(SHIPPER, { values: typed, page1Done: false }, new Date());
  const { router } = open();
  fireEvent.click(await button("BK-000007"));
  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  expect(await city()).toBe("Allen");
  expect(loadDraft(SHIPPER, new Date())?.values.origin.city).toBe("Allen");
});

// Case 10
test("the button is disabled while it works, and one press makes one request", async () => {
  let release: (response: Response) => void = () => {};
  const { api, router } = open({
    [REQUEST]: () => new Promise<Response>((resolve) => (release = resolve)),
  });
  const press = await button("BK-000007");
  fireEvent.click(press);
  fireEvent.click(press);
  await waitFor(() => expect((press as HTMLButtonElement).disabled).toBe(true));
  expect(api.count(REQUEST)).toBe(1);
  release(json(original));
  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
});

test("a failed copy says so, stays on the list, and leaves the draft alone", async () => {
  const typed = emptyForm();
  typed.origin.city = "Reno";
  saveDraft(SHIPPER, { values: typed, page1Done: false }, new Date());
  const before = localStorage.getItem(draftKey(SHIPPER));
  const { router } = open({ [REQUEST]: () => json({}, 500) });
  fireEvent.click(await button("BK-000007"));
  expect(await screen.findByText("We could not copy that shipment. Try again.")).toBeTruthy();
  expect(router.state.location.pathname).toBe("/shipments");
  expect(localStorage.getItem(draftKey(SHIPPER))).toBe(before);
  expect((await button("BK-000007") as HTMLButtonElement).disabled).toBe(false);
});

test("a request that cannot be found says so in its own words", async () => {
  const { router } = open({ [REQUEST]: () => json({ detail: "Not found." }, 404) });
  fireEvent.click(await button("BK-000007"));
  expect(
    await screen.findByText("We could not find the original request for that shipment."),
  ).toBeTruthy();
  expect(router.state.location.pathname).toBe("/shipments");
  expect(localStorage.getItem(draftKey(SHIPPER))).toBeNull();
});

test("a copy that fails to open is cleared by the next try", async () => {
  let fail = true;
  const { router } = open({
    [REQUEST]: () => (fail ? json({}, 500) : json(original)),
  });
  fireEvent.click(await button("BK-000007"));
  await screen.findByText("We could not copy that shipment. Try again.");
  fail = false;
  fireEvent.click(await button("BK-000007"));
  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  expect(screen.queryByText("We could not copy that shipment. Try again.")).toBeNull();
});

// Case 1 of docs/slices/slice_12_contacts_on_repeat_booking.md
test("Book again also keeps a pointer to that booking, and nothing about its contacts", async () => {
  const { router } = open();
  fireEvent.click(await button("BK-000007"));
  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  expect(loadContactSource(SHIPPER, new Date())).toBe(7);
  const stored = localStorage.getItem(contactSourceKey(SHIPPER)) ?? "";
  expect(Object.keys(JSON.parse(stored)).sort()).toEqual(["bookingId", "savedAt", "version"]);
});

test("Book again on another shipment replaces the pointer", async () => {
  saveContactSource(SHIPPER, 3, new Date());
  const { router } = open();
  fireEvent.click(await button("BK-000007"));
  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  expect(loadContactSource(SHIPPER, new Date())).toBe(7);
});

test("a failed or not-found copy writes no pointer and leaves an existing one alone", async () => {
  saveContactSource(SHIPPER, 3, new Date());
  const { router } = open({ [REQUEST]: () => json({}, 500) });
  fireEvent.click(await button("BK-000007"));
  await screen.findByText("We could not copy that shipment. Try again.");
  expect(loadContactSource(SHIPPER, new Date())).toBe(3);
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  open({ [REQUEST]: () => json({ detail: "Not found." }, 404) });
  fireEvent.click(await button("BK-000007"));
  await screen.findByText("We could not find the original request for that shipment.");
  expect(loadContactSource(SHIPPER, new Date())).toBeNull();
  expect(router.state.location.pathname).toBe("/shipments");
});
