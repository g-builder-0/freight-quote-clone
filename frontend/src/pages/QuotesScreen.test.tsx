// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { json } from "../test/fakeApi";
import {
  CREATE,
  fillSampleItem,
  goToPage2,
  group,
  setup,
} from "../test/formHelpers";
import {
  DISPLAY_REQUEST,
  MID_WITH_FEES,
  NEWEST_SET,
  NOW,
  OLDER_SET,
  quote,
} from "../test/quoteData";

// Times are shown in the shipper's own clock; the tests pin the clock and the zone.
process.env.TZ = "America/Chicago";

const REQUEST = "GET /api/quote-requests/7/";
const QUOTES_GET = "GET /api/quote-requests/7/quotes/";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(NOW));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function open(quotes: unknown[] = NEWEST_SET, request: unknown = DISPLAY_REQUEST) {
  return setup(
    {
      [REQUEST]: () => json(request),
      [QUOTES_GET]: () => json({ quotes }),
    },
    ["/requests/7/quotes"],
  );
}

// The card itself, not the Book button beside it (Slice 21): its name also holds the carrier.
const card = async (name: RegExp) => {
  const found = (await screen.findAllByRole("button", { name })).find((b) =>
    b.classList.contains("quote-card"),
  );
  if (!found) throw new Error(`No quote card matches ${name}`);
  return found;
};

// 1
test("opening the screen reads the request and its quotes and creates nothing", async () => {
  const { api } = open();
  await screen.findByText("Loading your quotes…");
  await screen.findByRole("region", { name: "Your shipment" });
  expect(api.count(REQUEST)).toBe(1);
  expect(api.count(QUOTES_GET)).toBe(1);
  expect(api.calls.filter((c) => c.method === "POST")).toEqual([]);
});

// 2
test("only the newest set of quotes is shown", async () => {
  open([...NEWEST_SET, ...OLDER_SET]);
  await screen.findByText("$188.16");
  expect(screen.queryByText("$999.01")).toBeNull();
  expect(screen.queryByText("$999.02")).toBeNull();
  expect(screen.getAllByText(/^\$\d/).length).toBe(3);
});

// 3
test("quotes are grouped by delivery date, earliest first, with the carrier, total, days and expiry", async () => {
  open();
  await screen.findByText("$188.16");
  const dates = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
  expect(dates).toEqual(["Tue Nov 17", "Wed Nov 18"]);

  const tuesday = screen.getByRole("region", { name: "Tue Nov 17" });
  const names = Array.from(tuesday.querySelectorAll("button.quote-card")).map(
    (b) => b.textContent ?? "",
  );
  expect(names.length).toBe(2);
  expect(names[0]).toMatch(/Mid.*\$221\.76.*1 day.*Expires in 7 days/);
  expect(names[1]).toMatch(/Fast and Pricey.*\$264\.60.*1 day.*Expires in 7 days/);

  const wednesday = screen.getByRole("region", { name: "Wed Nov 18" });
  expect(wednesday.querySelector("button.quote-card")?.textContent).toMatch(
    /Cheap and Slow.*\$188\.16.*2 days.*Expires in 7 days/,
  );
});

// 4
test("the summary shows the route, the pickup date, the items and the total weight", async () => {
  open();
  const summary = await screen.findByRole("region", { name: "Your shipment" });
  expect(within(summary).getByText("Allen, TX 75002 to Dallas, TX 75201")).toBeTruthy();
  expect(within(summary).getByText(/Pickup Mon Nov 16/)).toBeTruthy();
  expect(within(summary).getByText(/1 pallet, 200 lb/)).toBeTruthy();
  expect(within(summary).queryByText(/100 Main St/)).toBeNull();
});

test("the summary counts each type and multiplies the weight of one unit by the quantity", async () => {
  const request = {
    ...DISPLAY_REQUEST,
    handling_units: [
      { ...DISPLAY_REQUEST.handling_units[0], id: 11, quantity: 2, weight_lb: 150 },
      { ...DISPLAY_REQUEST.handling_units[0], id: 12, unit_type: "crate", quantity: 1, weight_lb: 100 },
    ],
  };
  open(NEWEST_SET, request);
  const summary = await screen.findByRole("region", { name: "Your shipment" });
  expect(within(summary).getByText(/2 pallets, 1 crate, 400 lb/)).toBeTruthy();
});

// 5
test("selecting a quote opens the details pop-up with everything decided", async () => {
  const quotes = [NEWEST_SET[0], MID_WITH_FEES, NEWEST_SET[2]];
  const { router } = open(quotes);
  fireEvent.click(await card(/Mid/));
  const dialog = await screen.findByRole("dialog", { name: "Quote details: Mid" });
  const text = dialog.textContent ?? "";
  expect(text).toContain("Quote 32");
  expect(text).toContain("Pickup Mon Nov 16");
  expect(text).toMatch(/Delivery Thu Nov 19 \(3 days\)/);
  expect(text).toContain("Expires Nov 19, 2:41 PM CST");
  expect(text).toContain("Line-haul, class 55$314.16");
  expect(text).toContain("Fuel (32%)$176.69");
  expect(text).toContain("Residential delivery$100.00");
  expect(text).toContain("Liftgate$85.00");
  expect(text).toContain("Total$913.85");
  expect(text).toContain("Item 1: freight class 175");
  // Only the automatic fee gives a reason.
  expect(within(dialog).getAllByText(/Added because:/).length).toBe(1);
  expect(within(dialog).getByText("Added because: residential delivery address")).toBeTruthy();

  fireEvent.click(within(dialog).getByRole("button", { name: "Book this quote" }));
  expect(router.state.location.pathname).toBe("/quotes/32/book");
});

// 6
test("a quote that cannot be booked is marked with the reason and offers new quotes", async () => {
  const expired = quote({
    id: 41,
    carrier: { code: "mid", name: "Mid" },
    total: "221.76",
    transit_days: 1,
    estimated_delivery_date: "2026-11-17",
    expires_at: "2026-11-12T18:00:00Z",
    bookable: false,
    not_bookable_reason: "The quote has expired.",
  });
  const { router } = open([expired]);
  const cardButton = await card(/Mid/);
  expect(cardButton.textContent).toContain("The quote has expired.");
  expect(cardButton.textContent).not.toContain("Expires");
  fireEvent.click(cardButton);
  const dialog = await screen.findByRole("dialog", { name: "Quote details: Mid" });
  expect(within(dialog).getByText("The quote has expired.")).toBeTruthy();
  expect(within(dialog).queryByRole("button", { name: "Book this quote" })).toBeNull();
  fireEvent.click(within(dialog).getByRole("button", { name: "Get new quotes" }));
  await screen.findByRole("group", { name: "Pickup location" });
  expect(router.state.location.pathname).toBe("/");
});

// 7
test("the card gives the expiry date, 'today' on the day, and the pop-up gives the time", async () => {
  const today = quote({
    id: 42,
    carrier: { code: "mid", name: "Mid" },
    total: "221.76",
    expires_at: "2026-11-12T23:30:00Z", // 5:30 PM in Chicago, later today
  });
  open([today, NEWEST_SET[0]]);
  const todayCard = await card(/Mid/);
  expect(todayCard.textContent).toContain("Expires today");
  expect(todayCard.textContent).not.toMatch(/PM|:30/);
  const other = await card(/Cheap and Slow/);
  expect(other.textContent).toContain("Expires in 7 days");
  fireEvent.click(todayCard);
  const dialog = await screen.findByRole("dialog");
  expect(dialog.textContent).toContain("Expires Nov 12, 5:30 PM CST");
});

// 8
test("Change shipment and the browser's Back return to the form with the typed values", async () => {
  const { router, api } = setup(
    {
      [REQUEST]: () => json(DISPLAY_REQUEST),
      [QUOTES_GET]: () => json({ quotes: NEWEST_SET }),
    },
    ["/"],
  );
  await goToPage2();
  await fillSampleItem();
  fireEvent.click(screen.getByRole("button", { name: "Get quotes" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/requests/7/quotes"));
  await screen.findByText("$188.16");

  fireEvent.click(screen.getByRole("button", { name: "Change shipment" }));
  const delivery = await group("Delivery location");
  // The typed value (Chicago), not the saved request's (Dallas), proves the memory was used.
  expect((within(delivery).getByLabelText("City") as HTMLInputElement).value).toBe("Chicago");
  expect(router.state.location.pathname).toBe("/");

  // The browser's Back button: first to the quotes, then to page 2 of the form.
  await act(async () => {
    await router.navigate(-1);
  });
  await screen.findByText("$188.16");
  await act(async () => {
    await router.navigate(-1);
  });
  const item = await group("Item 1");
  expect((within(item).getByLabelText("Weight") as HTMLInputElement).value).toBe("400");
  expect(api.count(CREATE)).toBe(1);
});

// 9
test("after a reload, Change shipment refills the form from the saved request", async () => {
  const { router } = open();
  await screen.findByText("$188.16");
  fireEvent.click(screen.getByRole("button", { name: "Change shipment" }));
  const delivery = await group("Delivery location");
  expect((within(delivery).getByLabelText("City") as HTMLInputElement).value).toBe("Dallas");
  expect((within(delivery).getByLabelText("State") as HTMLSelectElement).value).toBe("TX");
  expect((screen.getByLabelText("Pickup date") as HTMLInputElement).value).toBe("2026-11-16");
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  const item = await group("Item 1");
  expect((within(item).getByLabelText("Weight") as HTMLInputElement).value).toBe("200");
  expect(router.state.location.pathname).toBe("/items");
});

// 10
test("a failed load shows a plain message and Try again reads the data again", async () => {
  let calls = 0;
  const { api } = setup(
    {
      [REQUEST]: () => json(DISPLAY_REQUEST),
      [QUOTES_GET]: () => {
        calls += 1;
        return calls === 1 ? json({ detail: "database exploded" }, 500) : json({ quotes: NEWEST_SET });
      },
    },
    ["/requests/7/quotes"],
  );
  await screen.findByText("We could not load your quotes. Please try again.");
  expect(document.body.textContent).not.toMatch(/database exploded|500/);
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByText("$188.16");
  expect(api.count(QUOTES_GET)).toBe(2);
});

test("no such request: a plain message and Start a new quote opens a blank form", async () => {
  setup(
    {
      [REQUEST]: () => json({ detail: "No such record." }, 404),
      [QUOTES_GET]: () => json({ detail: "No such record." }, 404),
    },
    ["/requests/7/quotes"],
  );
  await screen.findByText("We could not find this quote request.");
  expect(document.body.textContent).not.toMatch(/No such record|404/);
  fireEvent.click(screen.getByRole("button", { name: "Start a new quote" }));
  const pickup = await group("Pickup location");
  expect((within(pickup).getByLabelText("City") as HTMLInputElement).value).toBe("");
});

test("a request with no quotes: a plain message and Get new quotes refills the form", async () => {
  open([]);
  await screen.findByText("No quotes were made for this request.");
  fireEvent.click(screen.getByRole("button", { name: "Get new quotes" }));
  const delivery = await group("Delivery location");
  expect((within(delivery).getByLabelText("City") as HTMLInputElement).value).toBe("Dallas");
});

// 11
test("pressing Get quotes again without a change makes a new request with its own quotes", async () => {
  let created = 0;
  const { api, router } = setup(
    {
      [CREATE]: () => json({ id: ++created + 6 }, 201),
      [REQUEST]: () => json(DISPLAY_REQUEST),
      [QUOTES_GET]: () => json({ quotes: NEWEST_SET }),
      "POST /api/quote-requests/8/quotes/": () => json({ quotes: [] }, 201),
      "GET /api/quote-requests/8/": () => json({ ...DISPLAY_REQUEST, id: 8 }),
      "GET /api/quote-requests/8/quotes/": () => json({ quotes: NEWEST_SET }),
    },
    ["/"],
  );
  await goToPage2();
  await fillSampleItem();
  fireEvent.click(screen.getByRole("button", { name: "Get quotes" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/requests/7/quotes"));
  await screen.findByText("$188.16");

  fireEvent.click(screen.getByRole("button", { name: "Change shipment" }));
  await group("Delivery location");
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  await group("Item 1");
  fireEvent.click(screen.getByRole("button", { name: "Get quotes" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/requests/8/quotes"));
  expect(api.count(CREATE)).toBe(2);
  expect(api.count("POST /api/quote-requests/7/quotes/")).toBe(1);
  expect(api.count("POST /api/quote-requests/8/quotes/")).toBe(1);
});

// 12
test("cards open from the keyboard, the pop-up has a name and Close, and Escape returns focus", async () => {
  open();
  const mid = await card(/Mid/);
  mid.focus();
  fireEvent.click(mid); // Enter or Space on a button fires click
  const dialog = await screen.findByRole("dialog", { name: "Quote details: Mid" });
  expect(dialog.contains(document.activeElement)).toBe(true);
  expect(within(dialog).getByRole("button", { name: "Close" })).toBeTruthy();
  fireEvent.keyDown(dialog, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(mid);
});

// 5 (rule: only an automatic fee gives a reason)
test("a fee the shipper asked for never shows 'Added because', even if the API sent a reason", async () => {
  // The reason text is made up for this test; the real API leaves it blank for requested fees.
  const asked = quote({
    ...MID_WITH_FEES,
    line_items: MID_WITH_FEES.line_items.map((item) =>
      item.source === "requested" ? { ...item, reason: "made-up reason text" } : item,
    ),
  });
  open([asked]);
  fireEvent.click(await card(/Mid/));
  const dialog = await screen.findByRole("dialog");
  expect(within(dialog).queryByText(/made-up reason text/)).toBeNull();
  expect(within(dialog).getAllByText(/Added because:/).length).toBe(1);
});

// Slice 7: badges, logo, route graphic and skeleton on the real screen.
test("cards show badges and carrier logos; the route graphic draws both ends", async () => {
  open();
  await screen.findByRole("region", { name: "Your shipment" });
  const cheap = await card(/Cheap and Slow/);
  expect(within(cheap).getByText("Lowest price")).toBeTruthy();
  expect(within(cheap).queryByText("Fastest")).toBeNull();
  // Mid and Fast both take one day, so both are Fastest.
  expect(within(await card(/^Mid/)).getByText("Fastest")).toBeTruthy();
  expect(within(await card(/^Fast/)).getByText("Fastest")).toBeTruthy();
  const logo = cheap.querySelector(".carrier-logo");
  expect(logo?.textContent).toBe("CS");
  expect(logo?.getAttribute("aria-hidden")).toBe("true");
  const route = document.querySelector(".route-line");
  expect(route?.getAttribute("aria-hidden")).toBe("true");
  expect(route?.textContent).toContain("Allen, TX");
  expect(route?.textContent).toContain("Dallas, TX");
  // The full text line stays for screen readers.
  expect(screen.getByText("Allen, TX 75002 to Dallas, TX 75201")).toBeTruthy();
});

// Slice 7 example 9
test("while loading there are skeleton shapes and the same status text; then they are gone", async () => {
  open();
  const status = (await screen.findByText("Loading your quotes…")).closest('[role="status"]');
  expect(status?.querySelector(".skeleton")?.getAttribute("aria-hidden")).toBe("true");
  await screen.findByRole("region", { name: "Your shipment" });
  expect(document.querySelector(".skeleton")).toBeNull();
});
