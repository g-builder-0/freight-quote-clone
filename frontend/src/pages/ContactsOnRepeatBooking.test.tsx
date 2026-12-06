// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { clearContactSource, contactSourceKey, loadContactSource, saveContactSource } from "../booking/contactSource";
import { BOOKING, CASE1_INSTRUCTIONS } from "../test/bookingData";
import { json, limitsBody, SHIPPER } from "../test/fakeApi";
import { LIMITS, setup } from "../test/formHelpers";
import { DANA, DISPLAY_REQUEST, MARCUS, MID_QUOTE, NEWEST_SET, NOW } from "../test/quoteData";

process.env.TZ = "America/Chicago";

// Cases 4 to 10 of docs/slices/slice_12_contacts_on_repeat_booking.md.
const QUOTE = "GET /api/quotes/32/";
const REQUEST = "GET /api/quote-requests/7/";
const BOOK = "POST /api/quotes/32/bookings/";
const SOURCE = "GET /api/bookings/41/";
const CONFIRMED = "GET /api/bookings/1/";
const QUOTES_LIST = "GET /api/quote-requests/7/quotes/";

const OLD = { ...BOOKING, id: 41, booking_number: "BK-000041" };
const BOOKED = { id: 1, booking_number: "BK-000042", status: "booked", booked_at: "2026-11-25T15:30:00Z", events: [] };
const COPIED = "Contacts copied from BK-000041. Check them before you book.";
const NOT_COPIED = "We could not copy the contacts from your earlier shipment. Enter them below.";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(NOW));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function open(extra: Parameters<typeof setup>[0] = {}, withPointer = true) {
  if (withPointer) saveContactSource(SHIPPER, 41, new Date());
  return setup(
    {
      [QUOTE]: () => json(MID_QUOTE),
      [REQUEST]: () => json(DISPLAY_REQUEST),
      [SOURCE]: () => json(OLD),
      [BOOK]: () => json(BOOKED, 201),
      [CONFIRMED]: () => json(BOOKED),
      [QUOTES_LIST]: () => json({ quotes: NEWEST_SET }),
      ...extra,
    },
    ["/quotes/32/book"],
  );
}

const shipper = () => screen.findByRole("group", { name: "Shipper contact" });
const receiver = () => screen.findByRole("group", { name: "Receiver contact" });
const bookButton = () => screen.findByRole("button", { name: "Book for $221.76" });
const field = (scope: HTMLElement, label: string) => within(scope).getByLabelText(label) as HTMLInputElement;
const note = () => screen.queryByText(COPIED);
const contacts = async () => {
  const a = await shipper();
  const b = await receiver();
  return ["Name", "Phone", "Email"].flatMap((l) => [field(a, l).value, field(b, l).value]);
};
const BLANK = ["", "", "", "", "", ""];

// Case 5
test("with a pointer, both contacts are copied from that booking, the instructions are not, and a note names it", async () => {
  const { api } = open();
  expect(await screen.findByText(COPIED)).toBeTruthy();
  const a = await shipper();
  const b = await receiver();
  expect([field(a, "Name").value, field(a, "Phone").value, field(a, "Email").value]).toEqual([DANA.name, DANA.phone, DANA.email]);
  expect([field(b, "Name").value, field(b, "Phone").value, field(b, "Email").value]).toEqual([MARCUS.name, MARCUS.phone, MARCUS.email]);
  expect((screen.getByLabelText("Special instructions (optional)") as HTMLTextAreaElement).value).toBe("");
  expect(CASE1_INSTRUCTIONS).not.toBe("");
  expect(api.count(SOURCE)).toBe(1);
});

test("the copied contacts can be edited, and the booking is sent with what is on the screen", async () => {
  const { api } = open();
  await screen.findByText(COPIED);
  fireEvent.change(field(await receiver(), "Phone"), { target: { value: "404-555-0199" } });
  fireEvent.click(await bookButton());
  await waitFor(() => expect(api.count(BOOK)).toBe(1));
  expect(api.last(BOOK)).toEqual({
    shipper_contact: DANA,
    receiver_contact: { ...MARCUS, phone: "404-555-0199" },
  });
});

test("the note stays after a failed booking attempt and the pointer is kept", async () => {
  open({ [BOOK]: () => json({ shipper_contact: { phone: ["Enter a valid phone number."] } }, 400) });
  await screen.findByText(COPIED);
  fireEvent.click(await bookButton());
  await screen.findByText("Enter a valid phone number.");
  expect(note()).not.toBeNull();
  expect(loadContactSource(SHIPPER, new Date())).toBe(41);
});

test("reloading the booking page fills the contacts in again: the pointer survives, nothing else was stored", async () => {
  open();
  await screen.findByText(COPIED);
  for (const [key, value] of Object.entries(localStorage)) {
    if (key !== contactSourceKey(SHIPPER)) expect(String(value)).not.toContain(DANA.phone);
    expect(String(value)).not.toContain(MARCUS.email);
  }
  cleanup();
  vi.unstubAllGlobals();
  open({}, false);
  await screen.findByText(COPIED);
  expect(await contacts()).toEqual([DANA.name, MARCUS.name, DANA.phone, MARCUS.phone, DANA.email, MARCUS.email]);
});

// Case 6
test("without a pointer no booking is read, no note is shown and the contacts are blank", async () => {
  const { api } = open({}, false);
  await bookButton();
  expect(await contacts()).toEqual(BLANK);
  expect(note()).toBeNull();
  expect(api.calls.filter((c) => c.path.startsWith("/api/bookings/"))).toEqual([]);
});

test("another account's pointer is not used", async () => {
  saveContactSource("marcus@example.com", 41, new Date());
  const { api } = open({}, false);
  await bookButton();
  expect(await contacts()).toEqual(BLANK);
  expect(api.count(SOURCE)).toBe(0);
});

test("an old or damaged pointer is ignored, removed, and nothing is read", async () => {
  localStorage.setItem(contactSourceKey(SHIPPER), JSON.stringify({ version: 1, savedAt: "2026-10-01T00:00:00Z", bookingId: 41 }));
  const { api } = open({}, false);
  await bookButton();
  expect(await contacts()).toEqual(BLANK);
  expect(api.count(SOURCE)).toBe(0);
  expect(localStorage.getItem(contactSourceKey(SHIPPER))).toBeNull();
});

// Case 7
test("what the shipper has already typed is never replaced, and then no note appears", async () => {
  let release: (r: Response) => void = () => {};
  const { api } = open({ [SOURCE]: () => new Promise<Response>((resolve) => (release = resolve)) });
  const a = await shipper();
  fireEvent.change(field(a, "Name"), { target: { value: "Pat Kim" } });
  await waitFor(() => expect(api.count(SOURCE)).toBe(1));
  await act(async () => release(json(OLD)));
  expect(field(a, "Name").value).toBe("Pat Kim");
  expect(field(a, "Phone").value).toBe("");
  expect(field(await receiver(), "Name").value).toBe("");
  expect(note()).toBeNull();
});

// Case 8
test("a failed read leaves an empty form with a message, keeps the pointer, and the booking still works", async () => {
  const { api } = open({ [SOURCE]: () => json({ detail: "boom" }, 500) });
  expect(await screen.findByText(NOT_COPIED)).toBeTruthy();
  expect(document.body.textContent).not.toContain("boom");
  expect(await contacts()).toEqual(BLANK);
  expect(loadContactSource(SHIPPER, new Date())).toBe(41);
  const a = await shipper();
  const b = await receiver();
  for (const [scope, who] of [[a, DANA], [b, MARCUS]] as const) {
    fireEvent.change(field(scope, "Name"), { target: { value: who.name } });
    fireEvent.change(field(scope, "Phone"), { target: { value: who.phone } });
    fireEvent.change(field(scope, "Email"), { target: { value: who.email } });
  }
  fireEvent.click(await bookButton());
  await waitFor(() => expect(api.count(BOOK)).toBe(1));
});

test("a connection that fails outright says the same, and keeps the pointer", async () => {
  open({ [SOURCE]: () => Promise.reject(new TypeError("Failed to fetch")) });
  expect(await screen.findByText(NOT_COPIED)).toBeTruthy();
  expect(loadContactSource(SHIPPER, new Date())).toBe(41);
});

test("a booking that cannot be found says the same and removes the pointer", async () => {
  open({ [SOURCE]: () => json({ detail: "Not found." }, 404) });
  expect(await screen.findByText(NOT_COPIED)).toBeTruthy();
  expect(await contacts()).toEqual(BLANK);
  expect(loadContactSource(SHIPPER, new Date())).toBeNull();
});

test("a booking of another account answers 404 and nothing is copied", async () => {
  open({ [SOURCE]: () => json({ detail: "No Booking matches the given query." }, 404) });
  await screen.findByText(NOT_COPIED);
  expect(await contacts()).toEqual(BLANK);
  expect(note()).toBeNull();
});

test("a booking whose contacts are not text is not copied, and the message says so", async () => {
  open({ [SOURCE]: () => json({ ...OLD, receiver_contact: { name: "Marcus", phone: 4045550178, email: "m@example.com" } }) });
  expect(await screen.findByText(NOT_COPIED)).toBeTruthy();
  expect(await contacts()).toEqual(BLANK);
  expect(note()).toBeNull();
});

// Case 9
test("a completed booking removes the pointer", async () => {
  open();
  await screen.findByText(COPIED);
  fireEvent.click(await bookButton());
  await screen.findByRole("heading", { name: /booked|confirm/i });
  expect(loadContactSource(SHIPPER, new Date())).toBeNull();
});

test("a booking that did not go through keeps the pointer", async () => {
  open({ [BOOK]: () => json({ detail: "boom" }, 500) });
  await screen.findByText(COPIED);
  fireEvent.click(await bookButton());
  await waitFor(() => expect(screen.queryByText("Booking…")).toBeNull());
  expect(loadContactSource(SHIPPER, new Date())).toBe(41);
});

test("'Start a new quote' on a missing quote removes the pointer", async () => {
  open({ [QUOTE]: () => json({ detail: "No such record." }, 404) });
  fireEvent.click(await screen.findByRole("button", { name: "Start a new quote" }));
  await screen.findByRole("group", { name: "Pickup location" });
  expect(loadContactSource(SHIPPER, new Date())).toBeNull();
});

// Case 10
test("a quote that can no longer be booked does not read the old booking", async () => {
  const { api } = open({
    [QUOTE]: () => json({ ...MID_QUOTE, bookable: false, not_bookable_reason: "The quote has expired." }),
  });
  await screen.findByText("The quote has expired.");
  expect(api.count(SOURCE)).toBe(0);
  expect(loadContactSource(SHIPPER, new Date())).toBe(41);
});

test("when storage cannot be used the booking page is blank and works", async () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  const { api } = open({}, false);
  await bookButton();
  expect(await contacts()).toEqual(BLANK);
  expect(api.count(SOURCE)).toBe(0);
  clearContactSource(SHIPPER);
});

test("the limits call is untouched by this slice", () => {
  expect(LIMITS).toBe("GET /api/limits/");
  expect(limitsBody.text.special_instructions_max).toBeGreaterThan(0);
});
