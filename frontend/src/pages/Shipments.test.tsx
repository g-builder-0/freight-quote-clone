// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, expect, test, vi } from "vitest";
import App from "../App";
import { fakeApi, json, limitsBody, SHIPPER, type Handler } from "../test/fakeApi";

process.env.TZ = "America/Chicago";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const ME = "GET /api/auth/me/";
const LIST = "GET /api/bookings/";
const SIGNED_OUT = () => json({ detail: "Sign in to continue." }, 401);

function row(id: number, overrides: Record<string, unknown> = {}) {
  return {
    id,
    booking_number: `BK-${String(id).padStart(6, "0")}`,
    status: "booked",
    carrier: { code: "mid", name: "Mid-Range Freight" },
    confirmation_total: "384.00",
    booked_at: "2026-11-25T15:30:00Z",
    quote_request: id + 100,
    pickup_date: "2026-11-30",
    origin: { city: "Allen", state: "TX" },
    destination: { city: "Dallas", state: "TX" },
    items: [{ unit_type: "pallet", quantity: 1, weight_lb: 1000 }],
    ...overrides,
  };
}

function page(results: unknown[], extra: Record<string, unknown> = {}) {
  return { count: results.length, next: null, previous: null, results, ...extra };
}

function open(routes: Record<string, Handler>, entry = "/shipments") {
  const api = fakeApi(routes);
  vi.stubGlobal("fetch", vi.fn(api.fetch));
  const router = createMemoryRouter([{ path: "*", element: <App /> }], { initialEntries: [entry] });
  render(<RouterProvider router={router} />);
  return { api, router };
}

const lists = (api: ReturnType<typeof fakeApi>) =>
  api.calls.filter((c) => `${c.method} ${c.path}` === LIST);

// Slice 21, case 6
test("each row shows its items in the same words as the quotes page", async () => {
  open({
    "GET /api/limits/": () => json(limitsBody),
    [LIST]: () =>
      json(
        page([
          row(1),
          row(2, {
            items: [
              { unit_type: "pallet", quantity: 1, weight_lb: 1200 },
              { unit_type: "crate", quantity: 2, weight_lb: 100 },
            ],
          }),
        ]),
      ),
  });
  await screen.findByText("BK-000001");
  expect(screen.getByText("1 pallet, 1000 lb")).toBeTruthy();
  expect(screen.getByText("1 pallet, 2 crates, 1400 lb")).toBeTruthy();
});

// Case 11
test("the header has a My shipments link that opens the list", async () => {
  const { router } = open({
    "GET /api/limits/": () => json(limitsBody),
    [LIST]: () => json(page([row(1)])),
  }, "/");
  const link = (await screen.findByRole("link", { name: "My shipments" })) as HTMLAnchorElement;
  expect(link.closest("header")).not.toBeNull();
  fireEvent.click(link);
  await screen.findByText("BK-000001");
  expect(router.state.location.pathname).toBe("/shipments");
});

test("signed out, the list sends the shipper to sign in and back again", async () => {
  const { router } = open({
    [ME]: SIGNED_OUT,
    "POST /api/auth/login/": () => json({ email: SHIPPER }),
    [LIST]: () => json(page([row(1)])),
  });
  await screen.findByRole("heading", { name: "Sign in" });
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: SHIPPER } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "a-good-password-1" } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  await screen.findByText("BK-000001");
  expect(router.state.location.pathname).toBe("/shipments");
});

// Case 12
test("each row shows the booking number, route, carrier, pickup, price, status and booked date", async () => {
  open({
    [LIST]: () =>
      json(
        page([
          row(1),
          row(2, {
            status: "delivered",
            carrier: { code: "fast", name: "Fast Freight" },
            confirmation_total: "1020.50",
            origin: { city: "Plano", state: "TX" },
            destination: { city: "Atlanta", state: "GA" },
            pickup_date: "2026-12-02",
          }),
        ]),
      ),
  });
  const first = (await screen.findByText("BK-000001")).closest("li") as HTMLElement;
  for (const text of [
    "Allen, TX",
    "Dallas, TX",
    "Mid-Range Freight",
    "Pickup Mon Nov 30",
    "$384.00",
    "Booked",
    "Booked Nov 25",
  ]) {
    expect(within(first).getAllByText(text, { exact: false }).length).toBeGreaterThan(0);
  }
  const second = screen.getByText("BK-000002").closest("li") as HTMLElement;
  for (const text of ["Plano, TX", "Atlanta, GA", "Fast Freight", "Pickup Wed Dec 2", "$1020.50", "Delivered"]) {
    expect(within(second).getAllByText(text, { exact: false }).length).toBeGreaterThan(0);
  }
});

test("each row links to its booking's confirmation page", async () => {
  const { router } = open({
    [LIST]: () => json(page([row(1), row(2)])),
    "GET /api/bookings/2/": () => json({}, 500),
  });
  const link = (await screen.findByText("BK-000002")).closest("a") as HTMLAnchorElement;
  expect(link.getAttribute("href")).toBe("/bookings/2");
  fireEvent.click(link);
  await waitFor(() => expect(router.state.location.pathname).toBe("/bookings/2"));
});

// Case 13
test("choosing a status asks the API for it, from page 1, and All removes it", async () => {
  const { api, router } = open(
    { [LIST]: () => json(page([row(1)], { count: 23, previous: "x" })) },
    "/shipments?page=2",
  );
  await screen.findByText("BK-000001");
  expect(lists(api)[0].search).toBe("?page=2");
  const select = screen.getByLabelText("Status") as HTMLSelectElement;
  expect(Array.from(select.options).map((o) => o.textContent)).toEqual([
    "All",
    "Booked",
    "Picked up",
    "In transit",
    "Delivered",
    "Cancelled",
  ]);
  fireEvent.change(select, { target: { value: "delivered" } });
  await waitFor(() => expect(lists(api)).toHaveLength(2));
  expect(lists(api)[1].search).toBe("?status=delivered");
  expect(router.state.location.search).toBe("?status=delivered");
  fireEvent.change(screen.getByLabelText("Status"), { target: { value: "" } });
  await waitFor(() => expect(lists(api)).toHaveLength(3));
  expect(lists(api)[2].search).toBe("");
  expect(router.state.location.search).toBe("");
});

test("a status in the address that the page does not know is treated as All", async () => {
  const { api } = open({ [LIST]: () => json(page([row(1)])) }, "/shipments?status=lost");
  await screen.findByText("BK-000001");
  expect(lists(api)[0].search).toBe("");
  expect((screen.getByLabelText("Status") as HTMLSelectElement).value).toBe("");
});

// Case 14
test("Next and Previous follow the API's links and the page stays in the address", async () => {
  const { api, router } = open({
    [LIST]: (call) =>
      call.search === "?page=2"
        ? json(page([row(21)], { count: 21, previous: "http://x/api/bookings/" }))
        : json(page([row(1)], { count: 21, next: "http://x/api/bookings/?page=2" })),
  });
  await screen.findByText("BK-000001");
  expect((screen.getByRole("button", { name: "Previous" }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByText("21 shipments")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  await screen.findByText("BK-000021");
  expect(router.state.location.search).toBe("?page=2");
  expect((screen.getByRole("button", { name: "Next" }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Previous" }));
  await screen.findByText("BK-000001");
  expect(router.state.location.search).toBe("");
  expect(lists(api).map((c) => c.search)).toEqual(["", "?page=2", ""]);
});

test("opening the address with a page asks for that page; a bad page number asks for page 1", async () => {
  const { api } = open({ [LIST]: () => json(page([row(1)])) }, "/shipments?page=3");
  await screen.findByText("BK-000001");
  expect(lists(api)[0].search).toBe("?page=3");
  cleanup();
  const again = open({ [LIST]: () => json(page([row(1)])) }, "/shipments?page=abc");
  await screen.findByText("BK-000001");
  expect(lists(again.api)[0].search).toBe("");
});

test("a page past the end says so and offers the first page", async () => {
  const { api } = open(
    { [LIST]: (call) => (call.search ? json({ detail: "Invalid page." }, 404) : json(page([row(1)]))) },
    "/shipments?page=9",
  );
  await screen.findByText("That page does not exist.");
  fireEvent.click(screen.getByRole("button", { name: "Go to the first page" }));
  await screen.findByText("BK-000001");
  expect(lists(api).map((c) => c.search)).toEqual(["?page=9", ""]);
});

// Case 15
test("with no shipments at all the page says so and offers to start a quote", async () => {
  open({ [LIST]: () => json(page([])) });
  await screen.findByText("You have no shipments yet.");
  expect((screen.getByRole("link", { name: "Start a quote" }) as HTMLAnchorElement).getAttribute("href")).toBe("/");
});

test("with a filter and nothing matching the page says so and can clear the filter", async () => {
  const { api } = open({
    [LIST]: (call) => (call.search ? json(page([])) : json(page([row(1)]))),
  }, "/shipments?status=cancelled");
  await screen.findByText("No shipments match these filters.");
  fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
  await screen.findByText("BK-000001");
  expect(lists(api).map((c) => c.search)).toEqual(["?status=cancelled", ""]);
});

// Case 16
test("while the list loads there is a loading placeholder", async () => {
  let release: (response: Response) => void = () => {};
  const { api } = open({ [LIST]: () => new Promise<Response>((resolve) => (release = resolve)) });
  expect(await screen.findByText("Loading your shipments…")).toBeTruthy();
  // The loading text shows before the request is sent; release only once it has been.
  await waitFor(() => expect(api.count(LIST)).toBe(1));
  release(json(page([row(1)])));
  await screen.findByText("BK-000001");
});

test("a failed load shows an error and Try again reads the list again", async () => {
  let fail = true;
  const { api } = open({ [LIST]: () => (fail ? json({}, 500) : json(page([row(1)]))) });
  await screen.findByText("We could not load your shipments. Try again.");
  fail = false;
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByText("BK-000001");
  expect(lists(api)).toHaveLength(2);
});

test("a 401 in the middle of a session goes to the sign-in screen", async () => {
  open({ [LIST]: SIGNED_OUT });
  await screen.findByRole("heading", { name: "Sign in" });
});

// Case 17
test("the step bar is not shown on the shipments page", async () => {
  open({ [LIST]: () => json(page([row(1)])) });
  await screen.findByText("BK-000001");
  expect(screen.queryByRole("navigation", { name: "Progress" })).toBeNull();
});
