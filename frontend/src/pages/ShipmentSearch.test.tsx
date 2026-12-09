// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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
import { SAMPLE_SAVED_REQUEST } from "../test/quoteData";

process.env.TZ = "America/Chicago";

// Cases 14 to 21 of docs/slices/slice_14_search_shipments.md (cases 1 to 13 are the API's, in
// quotes/tests/test_booking_search.py).
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const LIST = "GET /api/bookings/";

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
  const api = fakeApi({ [LIST]: () => json(page([row(1)])), ...routes });
  vi.stubGlobal("fetch", vi.fn(api.fetch));
  const router = createMemoryRouter([{ path: "*", element: <App /> }], { initialEntries: [entry] });
  render(<RouterProvider router={router} />);
  return { api, router };
}

const lists = (api: ReturnType<typeof fakeApi>) =>
  api.calls.filter((c) => `${c.method} ${c.path}` === LIST);
const searches = (api: ReturnType<typeof fakeApi>) => lists(api).map((c) => c.search);

const box = () => screen.getByLabelText("Search") as HTMLInputElement;
const from = () => screen.getByLabelText("Pickup from") as HTMLInputElement;
const to = () => screen.getByLabelText("Pickup to") as HTMLInputElement;
const status = () => screen.getByLabelText("Status") as HTMLSelectElement;
const clearButton = () => screen.getByRole("button", { name: "Clear filters" }) as HTMLButtonElement;
const type = (input: HTMLInputElement, value: string) =>
  fireEvent.change(input, { target: { value } });
const submit = () => fireEvent.submit(screen.getByRole("search"));

// Case 14
test("the page has a search form with a labelled search box, two dates, the status filter and two buttons", async () => {
  open({});
  await screen.findByText("BK-000001");
  const form = screen.getByRole("search");
  for (const control of [box(), from(), to(), status()]) expect(form.contains(control)).toBe(true);
  expect(box().type).toBe("search");
  expect(box().maxLength).toBe(100);
  expect(from().type).toBe("date");
  expect(to().type).toBe("date");
  const search = screen.getByRole("button", { name: "Search" }) as HTMLButtonElement;
  expect(search.type).toBe("submit");
  expect(form.contains(search)).toBe(true);
  expect(clearButton().type).toBe("button");
});

test("Clear filters is disabled while there is nothing to clear", async () => {
  open({});
  await screen.findByText("BK-000001");
  expect(clearButton().disabled).toBe(true);
  type(box(), "dallas"); // typed, not yet searched: there is something to clear
  expect(clearButton().disabled).toBe(false);
});

// Case 15
test("typing sends nothing; searching sends the words once", async () => {
  const { api, router } = open({});
  await screen.findByText("BK-000001");
  type(box(), "d");
  type(box(), "da");
  type(box(), "dallas");
  expect(lists(api)).toHaveLength(1);
  submit();
  await waitFor(() => expect(lists(api)).toHaveLength(2));
  expect(searches(api)).toEqual(["", "?search=dallas"]);
  expect(router.state.location.search).toBe("?search=dallas");
});

test("a search with only spaces, or nothing, sends no search and changes nothing", async () => {
  const { api, router } = open({});
  await screen.findByText("BK-000001");
  type(box(), "   ");
  submit();
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(searches(api)).toEqual([""]);
  expect(router.state.location.search).toBe("");
});

test("the words are sent without the spaces around them", async () => {
  const { api } = open({});
  await screen.findByText("BK-000001");
  type(box(), "  dallas  ");
  submit();
  await waitFor(() => expect(lists(api)).toHaveLength(2));
  expect(searches(api)[1]).toBe("?search=dallas");
});

test("pressing the Search button is a form submit", async () => {
  const { api } = open({});
  await screen.findByText("BK-000001");
  type(box(), "chicago");
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
  await waitFor(() => expect(lists(api)).toHaveLength(2));
  expect(searches(api)[1]).toBe("?search=chicago");
});

// Case 16
test("the dates are sent as pickup_from and pickup_to when searching, one request for both", async () => {
  const { api, router } = open({});
  await screen.findByText("BK-000001");
  type(from(), "2026-12-01");
  type(to(), "2026-12-31");
  expect(lists(api)).toHaveLength(1);
  submit();
  await waitFor(() => expect(lists(api)).toHaveLength(2));
  expect(searches(api)[1]).toBe("?pickup_from=2026-12-01&pickup_to=2026-12-31");
  expect(router.state.location.search).toBe("?pickup_from=2026-12-01&pickup_to=2026-12-31");
});

test("one date alone is sent alone", async () => {
  const { api } = open({});
  await screen.findByText("BK-000001");
  type(to(), "2026-12-31");
  submit();
  await waitFor(() => expect(lists(api)).toHaveLength(2));
  expect(searches(api)[1]).toBe("?pickup_to=2026-12-31");
});

test("searching goes back to page 1", async () => {
  const { api, router } = open(
    { [LIST]: () => json(page([row(21)], { count: 41, previous: "x", next: "y" })) },
    "/shipments?page=2",
  );
  await screen.findByText("BK-000021");
  type(box(), "dallas");
  submit();
  await waitFor(() => expect(lists(api)).toHaveLength(2));
  expect(searches(api)).toEqual(["?page=2", "?search=dallas"]);
  expect(router.state.location.search).toBe("?search=dallas");
});

test("choosing a status keeps the words and dates that were searched and goes back to page 1", async () => {
  const { api } = open(
    { [LIST]: () => json(page([row(21)], { count: 41, previous: "x", next: "y" })) },
    "/shipments?search=dallas&pickup_from=2026-12-01&page=2",
  );
  await screen.findByText("BK-000021");
  fireEvent.change(status(), { target: { value: "delivered" } });
  await waitFor(() => expect(lists(api)).toHaveLength(2));
  expect(searches(api)[1]).toBe("?status=delivered&search=dallas&pickup_from=2026-12-01");
});

test("choosing a status also searches what is typed, so what is shown is what is listed", async () => {
  const { api } = open({});
  await screen.findByText("BK-000001");
  type(box(), "dallas");
  fireEvent.change(status(), { target: { value: "cancelled" } });
  await waitFor(() => expect(lists(api)).toHaveLength(2));
  expect(searches(api)[1]).toBe("?status=cancelled&search=dallas");
});

// Case 17
test("opening an address with words, dates, status and page asks for them and shows them", async () => {
  const { api } = open(
    {},
    "/shipments?status=delivered&search=dallas+chicago&pickup_from=2026-12-01&pickup_to=2026-12-31&page=2",
  );
  await screen.findByText("BK-000001");
  expect(searches(api)[0]).toBe(
    "?status=delivered&search=dallas%20chicago&pickup_from=2026-12-01&pickup_to=2026-12-31&page=2",
  );
  expect(box().value).toBe("dallas chicago");
  expect(from().value).toBe("2026-12-01");
  expect(to().value).toBe("2026-12-31");
  expect(status().value).toBe("delivered");
});

test("a date in the address that is not a real day is ignored", async () => {
  const { api } = open({}, "/shipments?pickup_from=nope&pickup_to=2026-02-30");
  await screen.findByText("BK-000001");
  expect(searches(api)[0]).toBe("");
  expect(from().value).toBe("");
  expect(to().value).toBe("");
});

test("a date written another way in the address is ignored", async () => {
  const { api } = open({}, "/shipments?pickup_from=2026-1-5&pickup_to=20261210");
  await screen.findByText("BK-000001");
  expect(searches(api)[0]).toBe("");
});

test("an unknown status in the address is ignored but the words and dates are kept", async () => {
  const { api } = open({}, "/shipments?status=lost&search=dallas");
  await screen.findByText("BK-000001");
  expect(searches(api)[0]).toBe("?search=dallas");
  expect(status().value).toBe("");
});

test("going to a different address puts that address's words in the boxes", async () => {
  const { router } = open({}, "/shipments?search=dallas&pickup_from=2026-12-01");
  await screen.findByText("BK-000001");
  type(box(), "dallas typed");
  await router.navigate("/shipments");
  await waitFor(() => expect(box().value).toBe(""));
  expect(from().value).toBe("");
});

test("a reload of a searched address shows the same list as the search did", async () => {
  const { api, router } = open({});
  await screen.findByText("BK-000001");
  type(box(), "dallas");
  type(from(), "2026-12-01");
  submit();
  await waitFor(() => expect(lists(api)).toHaveLength(2));
  const address = router.state.location.pathname + router.state.location.search;
  cleanup();
  const again = open({}, address);
  await screen.findByText("BK-000001");
  expect(searches(again.api)[0]).toBe(searches(api)[1]);
  expect(box().value).toBe("dallas");
});

// Case 18
test("filters that match nothing say so and offer the one Clear filters button", async () => {
  const { api, router } = open(
    { [LIST]: (call) => (call.search ? json(page([])) : json(page([row(1)]))) },
    "/shipments?search=nowhere",
  );
  await screen.findByText("No shipments match these filters.");
  expect(screen.queryByRole("link", { name: "Start a quote" })).toBeNull();
  expect(screen.getAllByRole("button", { name: "Clear filters" })).toHaveLength(1);
  fireEvent.click(clearButton());
  await screen.findByText("BK-000001");
  expect(searches(api)).toEqual(["?search=nowhere", ""]);
  expect(router.state.location.search).toBe("");
  expect(box().value).toBe("");
});

test("a pickup day alone that matches nothing is a filter too, not an empty account", async () => {
  for (const entry of ["/shipments?pickup_from=2026-12-01", "/shipments?pickup_to=2026-12-01"]) {
    open({ [LIST]: () => json(page([])) }, entry);
    await screen.findByText("No shipments match these filters.");
    expect(screen.queryByText("You have no shipments yet.")).toBeNull();
    expect(clearButton().disabled).toBe(false);
    cleanup();
  }
});

test("with no filters and no bookings the page still offers to start a quote", async () => {
  open({ [LIST]: () => json(page([])) });
  await screen.findByText("You have no shipments yet.");
  expect(screen.getByRole("link", { name: "Start a quote" })).toBeTruthy();
  expect(screen.queryByText("No shipments match these filters.")).toBeNull();
});

test("Clear filters empties the words, dates, status and page", async () => {
  const { api, router } = open(
    {},
    "/shipments?status=delivered&search=dallas&pickup_from=2026-12-01&pickup_to=2026-12-31&page=2",
  );
  await screen.findByText("BK-000001");
  fireEvent.click(clearButton());
  await waitFor(() => expect(lists(api)).toHaveLength(2));
  expect(searches(api)[1]).toBe("");
  expect(router.state.location.search).toBe("");
  expect([box().value, from().value, to().value, status().value]).toEqual(["", "", "", ""]);
  expect(clearButton().disabled).toBe(true);
});

test("Clear filters also empties what was typed but not yet searched", async () => {
  const { api } = open({});
  await screen.findByText("BK-000001");
  type(box(), "dallas");
  fireEvent.click(clearButton());
  expect(box().value).toBe("");
  expect(lists(api)).toHaveLength(1);
});

// Case 19
test("a message from the API about the words is shown by the search box and the list is not", async () => {
  const { api } = open(
    {
      [LIST]: (call) =>
        call.search
          ? json({ search: ["Use at most 5 words to search."] }, 400)
          : json(page([row(1)])),
    },
    "/shipments",
  );
  await screen.findByText("BK-000001");
  type(box(), "a b c d e f");
  submit();
  const message = await screen.findByText("Use at most 5 words to search.");
  expect(box().getAttribute("aria-invalid")).toBe("true");
  expect(box().getAttribute("aria-describedby")).toBe(message.id);
  expect(screen.queryByText("BK-000001")).toBeNull();
  expect(screen.queryByText("We could not load your shipments. Try again.")).toBeNull();
  // The controls still work: a fixed search loads the list and the message goes.
  type(box(), "a b");
  submit();
  expect(searches(api)).toEqual(["", "?search=a%20b%20c%20d%20e%20f"]);
});

test("after a 400 the shipper can fix the words and search again", async () => {
  const { api } = open({
    [LIST]: (call) =>
      call.search === "?search=a%20b%20c%20d%20e%20f"
        ? json({ search: ["Use at most 5 words to search."] }, 400)
        : json(page([row(1)])),
  });
  await screen.findByText("BK-000001");
  type(box(), "a b c d e f");
  submit();
  await screen.findByText("Use at most 5 words to search.");
  type(box(), "a b");
  submit();
  await screen.findByText("BK-000001");
  expect(screen.queryByText("Use at most 5 words to search.")).toBeNull();
  expect(box().getAttribute("aria-invalid")).toBeNull();
  expect(searches(api)).toEqual(["", "?search=a%20b%20c%20d%20e%20f", "?search=a%20b"]);
});

test("a message about the dates is shown by the date it names, and a backwards range by Pickup from", async () => {
  open({
    [LIST]: (call) =>
      call.search
        ? json({ pickup_from: ["pickup_from must not be after pickup_to."] }, 400)
        : json(page([row(1)])),
  });
  await screen.findByText("BK-000001");
  type(from(), "2026-12-21");
  type(to(), "2026-12-10");
  submit();
  const message = await screen.findByText("pickup_from must not be after pickup_to.");
  expect(from().getAttribute("aria-describedby")).toBe(message.id);
  expect(from().getAttribute("aria-invalid")).toBe("true");
  expect(to().getAttribute("aria-invalid")).toBeNull();
});

test("a 400 with no message the page can place shows the ordinary load error and Try again", async () => {
  open({ [LIST]: (call) => (call.search ? json({}, 400) : json(page([row(1)]))) });
  await screen.findByText("BK-000001");
  type(box(), "x");
  submit();
  await screen.findByText("We could not load your shipments. Try again.");
  expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
});

test("a 400 from an address that is already wrong still shows the form so it can be cleared", async () => {
  const { api } = open(
    {
      [LIST]: (call) =>
        call.search ? json({ search: ["Use at most 5 words to search."] }, 400) : json(page([row(1)])),
    },
    "/shipments?search=a+b+c+d+e+f",
  );
  await screen.findByText("Use at most 5 words to search.");
  fireEvent.click(clearButton());
  await screen.findByText("BK-000001");
  expect(searches(api)).toEqual(["?search=a%20b%20c%20d%20e%20f", ""]);
});

// Case 20
test("Next and Previous keep every filter in the request and in the address", async () => {
  const filters = "?status=delivered&search=dallas&pickup_from=2026-12-01&pickup_to=2026-12-31";
  const { api, router } = open(
    {
      [LIST]: (call) =>
        call.search.includes("page=2")
          ? json(page([row(21)], { count: 21, previous: "http://x/api/bookings/" }))
          : json(page([row(1)], { count: 21, next: "http://x/api/bookings/?page=2" })),
    },
    `/shipments${filters}`,
  );
  await screen.findByText("BK-000001");
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  await screen.findByText("BK-000021");
  expect(router.state.location.search).toBe(`${filters}&page=2`);
  expect(searches(api)[1]).toBe(`${filters}&page=2`);
  fireEvent.click(screen.getByRole("button", { name: "Previous" }));
  await screen.findByText("BK-000001");
  expect(router.state.location.search).toBe(filters);
  expect(searches(api)[2]).toBe(filters);
});

test("the page past the end offers the first page and keeps the filters", async () => {
  const { api } = open(
    { [LIST]: (call) => (call.search.includes("page=9") ? json({ detail: "x" }, 404) : json(page([row(1)]))) },
    "/shipments?search=dallas&page=9",
  );
  await screen.findByText("That page does not exist.");
  fireEvent.click(screen.getByRole("button", { name: "Go to the first page" }));
  await screen.findByText("BK-000001");
  expect(searches(api)[1]).toBe("?search=dallas");
});

// Case 21
test("Book again still works on a searched list", async () => {
  const original = { ...SAMPLE_SAVED_REQUEST, id: 107, pickup_date: "2099-01-05" };
  const { api, router } = open(
    {
      "GET /api/limits/": () => json(limitsBody),
      "POST /api/class-preview/": () => json(classPreviewExample),
      "POST /api/price-preview/": () => json(pricePreviewExample),
      "GET /api/quote-requests/107/": () => json(original),
      [LIST]: () => json(page([row(7)])),
    },
    "/shipments?search=dallas",
  );
  fireEvent.click(await screen.findByRole("button", { name: "Book again: BK-000007" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  expect(api.count("GET /api/quote-requests/107/")).toBe(1);
});
