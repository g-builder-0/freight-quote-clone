// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { json, limitsBody } from "../test/fakeApi";
import { LIMITS, setup } from "../test/formHelpers";
import { BOOKING as BOOKING_CASE_1 } from "../test/bookingData";
import {
  DANA,
  DISPLAY_REQUEST,
  MARCUS,
  MID_QUOTE,
  NEWEST_SET,
  NOW,
} from "../test/quoteData";

process.env.TZ = "America/Chicago";

const ME = "GET /api/auth/me/";
const SAVED = "GET /api/saved-contacts/";
const QUOTE = "GET /api/quotes/32/";
const REQUEST = "GET /api/quote-requests/7/";
const BOOK = "POST /api/quotes/32/bookings/";
const BOOKING = "GET /api/bookings/1/";
const QUOTES_LIST = "GET /api/quote-requests/7/quotes/";

const BOOKED = { id: 1, booking_number: "BK-000001", status: "booked", booked_at: "2026-11-25T15:30:00Z", events: [] };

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

function open(extra: Routes = {}, entries = ["/quotes/32/book"]) {
  return setup(
    {
      [QUOTE]: () => json(MID_QUOTE),
      [REQUEST]: () => json(DISPLAY_REQUEST),
      [BOOK]: () => json(BOOKED, 201),
      [BOOKING]: () => json({ ...BOOKED }),
      [QUOTES_LIST]: () => json({ quotes: NEWEST_SET }),
      ...extra,
    },
    entries,
  );
}

const shipper = () => screen.findByRole("group", { name: "Shipper contact" });
const receiver = () => screen.findByRole("group", { name: "Receiver contact" });
const bookButton = () => screen.findByRole("button", { name: "Book for $221.76" });

function typeIn(scope: HTMLElement, label: string, value: string) {
  fireEvent.change(within(scope).getByLabelText(label), { target: { value } });
}

async function fillContacts(
  s: { name: string; phone: string; email: string } = DANA,
  r: { name: string; phone: string; email: string } = MARCUS,
) {
  const a = await shipper();
  typeIn(a, "Name", s.name);
  typeIn(a, "Phone", s.phone);
  typeIn(a, "Email", s.email);
  const b = await receiver();
  typeIn(b, "Name", r.name);
  typeIn(b, "Phone", r.phone);
  typeIn(b, "Email", r.email);
}

// 1
test("opening the screen reads the quote, then its request, and creates nothing", async () => {
  const { api } = open();
  await screen.findByText("Loading your quote…");
  await bookButton();
  // The saved contacts (Slice 15) are a read too: the screen asks once and creates nothing.
  expect(
    api.calls.map((c) => `${c.method} ${c.path}`).filter((c) => c !== LIMITS && c !== ME && c !== SAVED),
  ).toEqual([QUOTE, REQUEST]);
  expect(api.count(SAVED)).toBe(1);
});

// 2
test("the summary shows the quote, the route, the pickup and the items, and nothing more", async () => {
  open();
  const summary = await screen.findByRole("region", { name: "Your quote" });
  const text = summary.textContent ?? "";
  expect(text).toContain("Mid");
  expect(text).toContain("$221.76");
  expect(text).toContain("Delivery Tue Nov 17 (1 day)");
  expect(text).toContain("Expires in 7 days");
  expect(text).toContain("Allen, TX 75002 to Dallas, TX 75201");
  expect(text).toContain("Pickup Mon Nov 16");
  expect(text).toContain("1 pallet, 200 lb");
  expect(text).not.toMatch(/Line-haul|Fuel|100 Main St/);
});

// Slice 21, case 10
test("the route is on screen once: both ends with their ZIP codes; the sentence is for screen readers", async () => {
  open();
  const summary = await screen.findByRole("region", { name: "Your quote" });
  const line = summary.querySelector(".route-line");
  expect(line?.textContent).toContain("Allen, TX");
  expect(line?.textContent).toContain("75002");
  expect(line?.textContent).toContain("Dallas, TX");
  expect(line?.textContent).toContain("75201");
  const sentence = within(summary).getByText("Allen, TX 75002 to Dallas, TX 75201");
  expect(sentence.className).toContain("sr-only");
});

test("the summary says 'Expires today' on the day the quote expires", async () => {
  open({ [QUOTE]: () => json({ ...MID_QUOTE, expires_at: "2026-11-12T23:30:00Z" }) });
  const summary = await screen.findByRole("region", { name: "Your quote" });
  expect(summary.textContent).toContain("Expires today");
});

// 3
test("the form has both contacts and the instructions with a counter whose limit comes from the API", async () => {
  open({
    [LIMITS]: () =>
      json({ ...limitsBody, text: { ...limitsBody.text, special_instructions_max: 300 } }),
  });
  const a = await shipper();
  for (const label of ["Name", "Phone", "Email"]) {
    expect(within(a).getByLabelText(label)).toBeTruthy();
    expect(within(await receiver()).getByLabelText(label)).toBeTruthy();
  }
  const box = screen.getByLabelText("Special instructions (optional)");
  expect(screen.getByText("0 of 300")).toBeTruthy();
  fireEvent.change(box, { target: { value: "Call first" } });
  expect(screen.getByText("10 of 300")).toBeTruthy();
});

// 4
test("empty fields are named under the field and nothing is sent", async () => {
  const { api } = open();
  fireEvent.click(await bookButton());
  const a = await shipper();
  expect(within(a).getByText("Enter a name.")).toBeTruthy();
  expect(within(a).getByText("Enter a phone number.")).toBeTruthy();
  expect(within(a).getByText("Enter an email address.")).toBeTruthy();
  const b = await receiver();
  expect(within(b).getByText("Enter a name.")).toBeTruthy();
  expect(within(b).getByText("Enter a phone number.")).toBeTruthy();
  expect(within(b).getByText("Enter an email address.")).toBeTruthy();
  expect(api.count(BOOK)).toBe(0);
});

test("a value of only spaces counts as empty", async () => {
  const { api } = open();
  await fillContacts({ name: "   ", phone: "972-555-0142", email: "a@b.co" });
  fireEvent.click(await bookButton());
  expect(within(await shipper()).getByText("Enter a name.")).toBeTruthy();
  expect(api.count(BOOK)).toBe(0);
});

test("instructions over the limit are refused with the limit from the API", async () => {
  const { api } = open({
    [LIMITS]: () =>
      json({ ...limitsBody, text: { ...limitsBody.text, special_instructions_max: 20 } }),
  });
  await fillContacts();
  fireEvent.change(await screen.findByLabelText("Special instructions (optional)"), {
    target: { value: "x".repeat(21) },
  });
  fireEvent.click(await bookButton());
  await screen.findByText("Special instructions can be at most 20 characters.");
  expect(api.count(BOOK)).toBe(0);
});

// 5
test("Book sends both contacts trimmed, the instructions only when given, and once per click", async () => {
  let release: (r: Response) => void = () => {};
  const pending = new Promise<Response>((resolve) => {
    release = resolve;
  });
  const { api } = open({ [BOOK]: () => pending });
  await fillContacts(
    { ...DANA, name: "  Dana Whitfield  " },
    { ...MARCUS, email: " marcus.bell@example.com " },
  );
  const button = await bookButton();
  fireEvent.click(button);
  fireEvent.click(button);
  await screen.findByRole("button", { name: "Booking…" });
  expect(api.count(BOOK)).toBe(1);
  expect(api.last(BOOK)).toEqual({ shipper_contact: DANA, receiver_contact: MARCUS });
  await act(async () => {
    release(json(BOOKED, 201));
  });
});

test("the instructions are sent when given", async () => {
  const { api } = open();
  await fillContacts();
  fireEvent.change(await screen.findByLabelText("Special instructions (optional)"), {
    target: { value: " Call 30 minutes before delivery. " },
  });
  fireEvent.click(await bookButton());
  await waitFor(() => expect(api.count(BOOK)).toBe(1));
  expect(api.last(BOOK)).toEqual({
    shipper_contact: DANA,
    receiver_contact: MARCUS,
    special_instructions: "Call 30 minutes before delivery.",
  });
});

// 6
test("a booking goes to the confirmation and replaces the booking screen in the history", async () => {
  const { router } = open({}, ["/requests/7/quotes", "/quotes/32/book"]);
  await fillContacts();
  fireEvent.click(await bookButton());
  await waitFor(() => expect(router.state.location.pathname).toBe("/bookings/1"));
  await act(async () => {
    await router.navigate(-1);
  });
  expect(router.state.location.pathname).toBe("/requests/7/quotes");
});

// 7
test("the API's messages for the contacts and instructions appear under their own fields", async () => {
  const { api } = open({
    [BOOK]: () =>
      json(
        {
          shipper_contact: {
            phone: ["Enter a 10-digit US phone number, for example 972-555-0142."],
          },
          receiver_contact: { email: ["Enter a valid email address."] },
          special_instructions: ["Special instructions can be at most 500 characters."],
        },
        400,
      ),
  });
  await fillContacts({ ...DANA, phone: "972-555" }, { ...MARCUS, email: "not-an-email" });
  fireEvent.click(await bookButton());
  const a = await shipper();
  await within(a).findByText("Enter a 10-digit US phone number, for example 972-555-0142.");
  expect(within(await receiver()).getByText("Enter a valid email address.")).toBeTruthy();
  expect(screen.getByText("Special instructions can be at most 500 characters.")).toBeTruthy();
  // The typed values stay, and nothing technical is shown.
  expect((within(a).getByLabelText("Phone") as HTMLInputElement).value).toBe("972-555");
  expect((within(await receiver()).getByLabelText("Email") as HTMLInputElement).value).toBe(
    "not-an-email",
  );
  expect(document.body.textContent).not.toMatch(/400|shipper_contact/);
  expect(api.count(BOOK)).toBe(1);
});

test("a problem with the whole request is shown above the form", async () => {
  open({ [BOOK]: () => json({ non_field_errors: ["Something is wrong with the request."] }, 400) });
  await fillContacts();
  fireEvent.click(await bookButton());
  await screen.findByText("Something is wrong with the request.");
});

// 8
test("a 409 keeps the typed values, shows the API's message and offers new quotes when the quote is no longer bookable", async () => {
  let reads = 0;
  const { api, router } = open({
    [BOOK]: () => json({ detail: "The quote has expired." }, 409),
    [QUOTE]: () => {
      reads += 1;
      return json(
        reads === 1
          ? MID_QUOTE
          : { ...MID_QUOTE, bookable: false, not_bookable_reason: "The quote has expired." },
      );
    },
  });
  await fillContacts();
  fireEvent.click(await bookButton());
  const message = await screen.findByText("The quote has expired.");
  expect(message).toBeTruthy();
  expect((within(await shipper()).getByLabelText("Name") as HTMLInputElement).value).toBe(
    "Dana Whitfield",
  );
  fireEvent.click(await screen.findByRole("button", { name: "Get new quotes" }));
  const delivery = await screen.findByRole("group", { name: "Delivery location" });
  expect((within(delivery).getByLabelText("City") as HTMLInputElement).value).toBe("Dallas");
  expect(router.state.location.pathname).toBe("/");
  expect(api.count(QUOTE)).toBe(2);
});

test("a 409 while the quote is still bookable offers Back to quotes", async () => {
  const { router } = open({
    [BOOK]: () => json({ detail: "This quote has already been booked." }, 409),
  });
  await fillContacts();
  fireEvent.click(await bookButton());
  await screen.findByText("This quote has already been booked.");
  fireEvent.click(await screen.findByRole("button", { name: "Back to quotes" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/requests/7/quotes"));
  expect(screen.queryByRole("button", { name: "Get new quotes" })).toBeNull();
});

// 8 (the choice of button follows the quote's state, never the wording of the message)
test("the button after a 409 follows the quote's state, not the words of the message", async () => {
  // Words say "booked" but the quote is read as unbookable: new quotes are offered.
  let reads = 0;
  open({
    [BOOK]: () => json({ detail: "This quote has already been booked." }, 409),
    [QUOTE]: () => {
      reads += 1;
      return json(
        reads === 1
          ? MID_QUOTE
          : { ...MID_QUOTE, bookable: false, not_bookable_reason: "This quote has already been booked." },
      );
    },
  });
  await fillContacts();
  fireEvent.click(await bookButton());
  await screen.findByRole("button", { name: "Get new quotes" });
  cleanup();

  // Words say "expired" but the quote is still bookable: only Back to quotes.
  open({ [BOOK]: () => json({ detail: "The quote has expired." }, 409) });
  await fillContacts();
  fireEvent.click(await bookButton());
  await screen.findByText("The quote has expired.");
  expect(screen.queryByRole("button", { name: "Get new quotes" })).toBeNull();
});

// 9
test("a quote that cannot be booked shows its reason and no form", async () => {
  const { router } = open({
    [QUOTE]: () =>
      json({
        ...MID_QUOTE,
        bookable: false,
        not_bookable_reason: "This quote has already been booked.",
      }),
  });
  await screen.findByText("This quote has already been booked.");
  // The reason replaces the expiry, as on the quotes screen's cards.
  expect(screen.getByRole("region", { name: "Your quote" }).textContent).not.toContain("Expires");
  expect(screen.queryByRole("button", { name: /^Book for/ })).toBeNull();
  expect(screen.queryByRole("group", { name: "Shipper contact" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Back to quotes" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/requests/7/quotes"));
});

test("Get new quotes on a quote that cannot be booked refills the form from the request", async () => {
  open({
    [QUOTE]: () =>
      json({ ...MID_QUOTE, bookable: false, not_bookable_reason: "The quote has expired." }),
  });
  fireEvent.click(await screen.findByRole("button", { name: "Get new quotes" }));
  const delivery = await screen.findByRole("group", { name: "Delivery location" });
  expect((within(delivery).getByLabelText("City") as HTMLInputElement).value).toBe("Dallas");
});

// 10
test("a failed booking keeps every value, says so plainly and sends again once when pressed again", async () => {
  let calls = 0;
  const { api } = open({
    [BOOK]: () => {
      calls += 1;
      return calls === 1 ? json({ detail: "server error" }, 500) : json(BOOKED, 201);
    },
  });
  await fillContacts();
  fireEvent.click(await bookButton());
  await screen.findByText("We could not book this quote. Please try again.");
  expect(document.body.textContent).not.toMatch(/server error|internal/i);
  expect((within(await receiver()).getByLabelText("Name") as HTMLInputElement).value).toBe(
    "Marcus Bell",
  );
  fireEvent.click(await bookButton());
  await waitFor(() => expect(api.count(BOOK)).toBe(2));
});

// 11
test("a failed load shows a plain message and Try again reads again", async () => {
  let calls = 0;
  const { api } = open({
    [QUOTE]: () => {
      calls += 1;
      return calls === 1 ? json({ detail: "boom" }, 500) : json(MID_QUOTE);
    },
  });
  await screen.findByText("We could not load your quote. Please try again.");
  expect(document.body.textContent).not.toMatch(/boom|500/);
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await bookButton();
  expect(api.count(QUOTE)).toBe(2);
});

test("no such quote: a plain message and Start a new quote opens a blank form", async () => {
  open({ [QUOTE]: () => json({ detail: "No such record." }, 404) });
  await screen.findByText("We could not find this quote.");
  fireEvent.click(screen.getByRole("button", { name: "Start a new quote" }));
  const pickup = await screen.findByRole("group", { name: "Pickup location" });
  expect((within(pickup).getByLabelText("City") as HTMLInputElement).value).toBe("");
});

// 12
test("a field's message is tied to the field and Back to quotes goes to the request's quotes", async () => {
  const { router } = open();
  fireEvent.click(await bookButton());
  const name = within(await shipper()).getByLabelText("Name");
  const messageId = name.getAttribute("aria-describedby");
  expect(messageId).toBeTruthy();
  expect(document.getElementById(messageId ?? "")?.textContent).toBe("Enter a name.");
  expect(name.getAttribute("aria-invalid")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "Back to quotes" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/requests/7/quotes"));
});

// 13 (the confirmation is its own screen now; its tests are in BookingConfirmedScreen.test.tsx)
test("after booking, the confirmation page shows the booking number", async () => {
  open({ [BOOKING]: () => json(BOOKING_CASE_1) }, ["/bookings/1"]);
  await screen.findByText("BK-000001");
});
