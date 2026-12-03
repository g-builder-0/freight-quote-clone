// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { json, limitsBody } from "../test/fakeApi";
import { LIMITS, setup } from "../test/formHelpers";
import {
  BILL_OF_LADING,
  BOOKING,
  CANCELLED_BOOKING,
  DELIVERED_BOOKING,
  IN_TRANSIT_BOOKING,
  PICKED_UP_BOOKING,
  CASE1_QUOTE,
} from "../test/bookingData";
import { DISPLAY_REQUEST, NOW } from "../test/quoteData";

process.env.TZ = "America/Chicago";

const ME = "GET /api/auth/me/";
const BOOKING_GET = "GET /api/bookings/1/";
const BOL = "GET /api/bookings/1/bill-of-lading/";
const LABELS = "GET /api/bookings/1/labels/";
const CANCEL = "POST /api/bookings/1/cancel/";
const QUOTE = "GET /api/quotes/32/";
const REQUEST = "GET /api/quote-requests/7/";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(NOW));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

type Routes = Parameters<typeof setup>[0];

function open(extra: Routes = {}, entries = ["/bookings/1"]) {
  return setup(
    {
      [BOOKING_GET]: () => json(BOOKING),
      [BOL]: () => json(BILL_OF_LADING),
      [QUOTE]: () => json(CASE1_QUOTE),
      [REQUEST]: () => json(DISPLAY_REQUEST),
      [CANCEL]: () => json(CANCELLED_BOOKING),
      ...extra,
    },
    entries,
  );
}

const withLimit = (cancel_reason_max: number): Routes => ({
  [LIMITS]: () => json({ ...limitsBody, text: { ...limitsBody.text, cancel_reason_max } }),
});

const cancelLink = () => screen.findByRole("button", { name: "Cancel booking" });
const dialog = () => screen.findByRole("dialog", { name: "Cancel booking BK-000001?" });
const reasonBox = (scope: HTMLElement) =>
  within(scope).getByLabelText("Reason for cancelling") as HTMLTextAreaElement;

async function openDialog() {
  fireEvent.click(await cancelLink());
  return await dialog();
}

async function cancelWith(reason: string) {
  const box = await openDialog();
  fireEvent.change(reasonBox(box), { target: { value: reason } });
  fireEvent.click(within(box).getByRole("button", { name: "Cancel booking" }));
  return box;
}

const fact = (name: string) =>
  screen.getByText(name, { selector: "dt" }).parentElement?.textContent ?? "";

function gate() {
  let open!: () => void;
  const promise = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { promise, open };
}

// 1
test("opening reads the booking, then the bill of lading and the quote, then the request, and creates nothing", async () => {
  const { api } = open();
  await screen.findByText("Loading your booking…");
  await screen.findByRole("heading", { name: "Booked" });
  const calls = api.calls.map((c) => `${c.method} ${c.path}`).filter((c) => c !== LIMITS && c !== ME);
  expect(calls).toHaveLength(4);
  expect(calls[0]).toBe(BOOKING_GET);
  expect(calls.slice(1, 3).sort()).toEqual([BOL, QUOTE].sort());
  expect(calls[3]).toBe(REQUEST);
});

// 2
test("the booked page shows the number and key facts, links to the documents and a cancel button", async () => {
  open();
  await screen.findByRole("heading", { name: "Booked" });
  expect(screen.getByText("BK-000001")).toBeTruthy();
  expect(fact("Carrier")).toContain("Mid");
  expect(fact("Pickup")).toContain("Mon Nov 30");
  expect(fact("Estimated delivery")).toContain("Thu Dec 3");
  expect(fact("Total")).toContain("$913.85");
  expect(screen.getByRole("link", { name: "Bill of lading" }).getAttribute("href")).toBe(
    "/bookings/1/bill-of-lading",
  );
  expect(screen.getByRole("link", { name: "Pallet labels" }).getAttribute("href")).toBe(
    "/bookings/1/labels",
  );
  expect(screen.getByRole("button", { name: "Cancel booking" })).toBeTruthy();
  const text = document.body.textContent ?? "";
  expect(text).not.toMatch(/Dana Whitfield|Marcus Bell|Line-haul|Fuel/);
});

// 3
test("a date that cannot be loaded says 'Date unavailable' and the rest of the page stays", async () => {
  open({ [BOL]: () => json({ detail: "boom" }, 500) });
  await screen.findByRole("heading", { name: "Booked" });
  expect(fact("Pickup")).toContain("Date unavailable");
  expect(fact("Estimated delivery")).toContain("Thu Dec 3");
  expect(screen.getByText("BK-000001")).toBeTruthy();
  expect(fact("Total")).toContain("$913.85");
  cleanup();

  open({ [QUOTE]: () => json({ detail: "boom" }, 500) });
  await screen.findByRole("heading", { name: "Booked" });
  expect(fact("Pickup")).toContain("Mon Nov 30");
  expect(fact("Estimated delivery")).toContain("Date unavailable");
  expect(fact("Total")).toContain("$913.85");
});

// 4
test("the cancel dialog opens on the reason box, shows the API's limit and gives the focus back", async () => {
  open(withLimit(120));
  const box = await openDialog();
  expect(within(box).getByText("This can't be undone. To ship again, you'll need new quotes.")).toBeTruthy();
  expect(document.activeElement).toBe(reasonBox(box));
  expect(within(box).getByText("0 of 120")).toBeTruthy();
  fireEvent.change(reasonBox(box), { target: { value: "Shipment date changed" } });
  expect(within(box).getByText("21 of 120")).toBeTruthy();

  fireEvent.keyDown(box, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancel booking" }));

  const again = await openDialog();
  fireEvent.click(within(again).getByRole("button", { name: "Keep booking" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancel booking" }));
});

// 5
test("an empty or spaces-only reason is named and nothing is sent", async () => {
  const { api } = open();
  const box = await cancelWith("   ");
  expect(within(box).getByText("Enter a reason for cancelling.")).toBeTruthy();
  expect(api.count(CANCEL)).toBe(0);
});

test("a reason over the limit from the API is named and nothing is sent", async () => {
  const { api } = open(withLimit(20));
  const box = await cancelWith("a".repeat(21));
  expect(within(box).getByText("A reason can be at most 20 characters.")).toBeTruthy();
  expect(api.count(CANCEL)).toBe(0);
});

// 6
test("the reason is trimmed, one click sends one request and the button says it is waiting", async () => {
  const wait = gate();
  const { api } = open({
    [CANCEL]: async () => {
      await wait.promise;
      return json(CANCELLED_BOOKING);
    },
  });
  const box = await openDialog();
  fireEvent.change(reasonBox(box), { target: { value: "  Shipment date changed  " } });
  const button = within(box).getByRole("button", { name: "Cancel booking" });
  fireEvent.click(button);
  fireEvent.click(button);
  await within(box).findByRole("button", { name: "Cancelling…" });
  wait.open();
  await screen.findByRole("heading", { name: "Cancelled" });
  expect(api.count(CANCEL)).toBe(1);
  expect(api.last(CANCEL)).toEqual({ reason: "Shipment date changed" });
});

// 7
test("after cancelling the page shows the cancelled state and no live labels or cancel link", async () => {
  open();
  await cancelWith("Shipper cancelled");
  await screen.findByRole("heading", { name: "Cancelled" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByText("Reason: Shipper cancelled")).toBeTruthy();
  expect(screen.getByText("No labels for a cancelled booking.")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Bill of lading" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Get new quotes" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Cancel booking" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Pallet labels" })).toBeNull();
});

// 8
test("a 400 shows the API's message under the reason box and keeps the typed reason", async () => {
  open({
    [CANCEL]: () => json({ reason: ["A reason can be at most 200 characters."] }, 400),
  });
  const box = await cancelWith("Shipment date changed");
  const message = await within(box).findByText("A reason can be at most 200 characters.");
  expect(reasonBox(box).getAttribute("aria-describedby")).toBe(message.id);
  expect(reasonBox(box).value).toBe("Shipment date changed");
  expect(screen.queryByRole("heading", { name: "Cancelled" })).toBeNull();
});

// 9
test("a 409 shows the API's message, reads the booking again and then shows the cancelled state", async () => {
  const second = gate();
  let reads = 0;
  const { api } = open({
    [BOOKING_GET]: async () => {
      reads += 1;
      if (reads === 1) return json(BOOKING);
      await second.promise;
      return json(CANCELLED_BOOKING);
    },
    [CANCEL]: () => json({ detail: "This booking is already cancelled." }, 409),
  });
  const box = await cancelWith("Shipment date changed");
  await within(box).findByText("This booking is already cancelled.");
  second.open();
  await screen.findByRole("heading", { name: "Cancelled" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(api.count(BOOKING_GET)).toBe(2);
});

// 10
test("another failure keeps the reason and pressing Cancel again sends the request once more", async () => {
  const { api } = open({ [CANCEL]: () => json({ detail: "boom" }, 500) });
  const box = await cancelWith("Shipment date changed");
  await within(box).findByText("We could not cancel this booking. Please try again.");
  expect(reasonBox(box).value).toBe("Shipment date changed");
  expect(within(box).queryByText("boom")).toBeNull();
  fireEvent.click(within(box).getByRole("button", { name: "Cancel booking" }));
  await waitFor(() => expect(api.count(CANCEL)).toBe(2));
});

// 11
test("a booking that is already cancelled opens in the cancelled state", async () => {
  const { api } = open({ [BOOKING_GET]: () => json(CANCELLED_BOOKING) });
  await screen.findByRole("heading", { name: "Cancelled" });
  expect(screen.getByText("Reason: Shipper cancelled")).toBeTruthy();
  expect(screen.getByText("No labels for a cancelled booking.")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Bill of lading" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Cancel booking" })).toBeNull();
  expect(api.count(BOL)).toBe(0);
  expect(api.count(LABELS)).toBe(0);
});

// 12
test("Get new quotes refills the form from the booking's request", async () => {
  const { router } = open({ [BOOKING_GET]: () => json(CANCELLED_BOOKING) });
  fireEvent.click(await screen.findByRole("button", { name: "Get new quotes" }));
  const delivery = await screen.findByRole("group", { name: "Delivery location" });
  expect((within(delivery).getByLabelText("City") as HTMLInputElement).value).toBe("Dallas");
  expect(router.state.location.pathname).toBe("/");
});

test("if the request could not be read, Get new quotes opens a blank form", async () => {
  const { router } = open({
    [BOOKING_GET]: () => json(CANCELLED_BOOKING),
    [REQUEST]: () => json({ detail: "boom" }, 500),
  });
  fireEvent.click(await screen.findByRole("button", { name: "Get new quotes" }));
  const delivery = await screen.findByRole("group", { name: "Delivery location" });
  expect((within(delivery).getByLabelText("City") as HTMLInputElement).value).toBe("");
  expect(router.state.location.pathname).toBe("/");
});

// 17
test("an unknown booking says so and offers a new quote", async () => {
  const { router } = open({ [BOOKING_GET]: () => json({ detail: "Not found." }, 404) });
  await screen.findByText("We could not find this booking.");
  fireEvent.click(screen.getByRole("button", { name: "Start a new quote" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
});

test("a failed load says so plainly and Try again reads it again", async () => {
  let reads = 0;
  const { api } = open({
    [BOOKING_GET]: () => {
      reads += 1;
      return reads === 1 ? json({ detail: "boom" }, 500) : json(BOOKING);
    },
  });
  await screen.findByText("We could not load your booking. Please try again.");
  expect(screen.queryByText("boom")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByRole("heading", { name: "Booked" });
  expect(api.count(BOOKING_GET)).toBe(2);
});

// 18
test("focus stays inside the open dialog when Tab is pressed", async () => {
  open();
  const box = await openDialog();
  const first = reasonBox(box);
  const last = within(box).getByRole("button", { name: "Cancel booking" });
  last.focus();
  fireEvent.keyDown(last, { key: "Tab" });
  expect(document.activeElement).toBe(first);
  fireEvent.keyDown(first, { key: "Tab", shiftKey: true });
  expect(document.activeElement).toBe(last);
});

test("the confirmation links and buttons can be reached from the keyboard", async () => {
  open();
  await screen.findByRole("heading", { name: "Booked" });
  for (const element of [
    screen.getByRole("link", { name: "Bill of lading" }),
    screen.getByRole("link", { name: "Pallet labels" }),
    screen.getByRole("button", { name: "Cancel booking" }),
  ]) {
    expect(element.tabIndex).toBeGreaterThanOrEqual(0);
  }
});

// Slice 4, case 14: the status timeline.
const steps = () =>
  within(screen.getByRole("list", { name: "Shipment progress" })).getAllByRole("listitem");
const stepNames = () => steps().map((step) => step.querySelector(".timeline-label")?.textContent);

test("a booked booking shows four steps with only the first reached and current", async () => {
  open();
  await screen.findByRole("heading", { name: "Booked" });
  expect(stepNames()).toEqual(["Booked", "Picked up", "In transit", "Delivered"]);
  expect(steps()[0].textContent).toContain("Wed, Nov 25, 9:30 AM CST");
  for (const step of steps().slice(1)) expect(step.textContent).toContain("Not yet");
  expect(steps().map((step) => step.getAttribute("aria-current"))).toEqual([
    "step",
    null,
    null,
    null,
  ]);
  expect(screen.getByRole("button", { name: "Cancel booking" })).toBeTruthy();
});

// Slice 6, case 4: the dot of a step is filled (class "reached") only once the step is reached.
test("reached steps carry the reached class that fills their dot", async () => {
  open({ [BOOKING_GET]: () => json(IN_TRANSIT_BOOKING) });
  await screen.findByRole("heading", { name: "In transit" });
  expect(steps().map((step) => step.classList.contains("reached"))).toEqual([
    true,
    true,
    true,
    false,
  ]);
});

test("a picked-up booking names the status, shows when and where, and cannot be cancelled", async () => {
  const { api } = open({ [BOOKING_GET]: () => json(PICKED_UP_BOOKING) });
  await screen.findByRole("heading", { name: "Picked up" });
  expect(steps()[1].textContent).toContain("Mon, Nov 30, 8:00 AM CST");
  expect(steps()[1].querySelector(".timeline-line")?.textContent).toBe("Dallas, TX");
  expect(steps()[1].getAttribute("aria-current")).toBe("step");
  expect(steps()[0].getAttribute("aria-current")).toBeNull();
  expect(steps()[2].textContent).toContain("Not yet");
  expect(screen.queryByRole("button", { name: "Cancel booking" })).toBeNull();
  expect(screen.getByRole("link", { name: "Pallet labels" })).toBeTruthy();
  expect(api.count(BOL)).toBe(1);
});

test("an in-transit booking shows the note of its latest event", async () => {
  open({ [BOOKING_GET]: () => json(IN_TRANSIT_BOOKING) });
  await screen.findByRole("heading", { name: "In transit" });
  const lines = Array.from(steps()[2].querySelectorAll(".timeline-line")).map((line) => line.textContent);
  expect(lines).toEqual(["Memphis, TN", "Departed terminal"]);
  expect(steps()[2].textContent).toContain("Departed terminal");
  expect(steps()[2].getAttribute("aria-current")).toBe("step");
  expect(steps()[3].textContent).toContain("Not yet");
});

test("a delivered booking has every step reached, the last one current, and no cancel button", async () => {
  open({ [BOOKING_GET]: () => json(DELIVERED_BOOKING) });
  await screen.findByRole("heading", { name: "Delivered" });
  for (const step of steps()) expect(step.textContent).not.toContain("Not yet");
  expect(steps()[3].textContent).toContain("Signed M. Bell");
  expect(steps().map((step) => step.getAttribute("aria-current"))).toEqual([null, null, null, "step"]);
  expect(screen.queryByRole("button", { name: "Cancel booking" })).toBeNull();
});

test("a cancelled booking has no timeline", async () => {
  open({ [BOOKING_GET]: () => json(CANCELLED_BOOKING) });
  await screen.findByRole("heading", { name: "Cancelled" });
  expect(screen.queryByRole("list", { name: "Shipment progress" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Cancel booking" })).toBeNull();
});

// Case 15
test("a 409 because the booking was picked up shows the message, then the new status", async () => {
  const second = gate();
  let reads = 0;
  const { api } = open({
    [BOOKING_GET]: async () => {
      reads += 1;
      if (reads === 1) return json(BOOKING);
      await second.promise;
      return json(PICKED_UP_BOOKING);
    },
    [CANCEL]: () =>
      json({ detail: "A booking that is picked up cannot be cancelled." }, 409),
  });
  const box = await cancelWith("Shipment date changed");
  await within(box).findByText("A booking that is picked up cannot be cancelled.");
  second.open();
  await screen.findByRole("heading", { name: "Picked up" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByRole("button", { name: "Cancel booking" })).toBeNull();
  expect(api.count(BOOKING_GET)).toBe(2);
});
