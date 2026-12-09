// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { loadContactSource, saveContactSource } from "../booking/contactSource";
import { BOOKING } from "../test/bookingData";
import { json, SHIPPER } from "../test/fakeApi";
import { setup } from "../test/formHelpers";
import { DANA, DISPLAY_REQUEST, MARCUS, MID_QUOTE, NOW } from "../test/quoteData";

process.env.TZ = "America/Chicago";

// Cases 10 to 13, 15 and 17 of docs/slices/slice_15_saved_contacts.md.
const QUOTE = "GET /api/quotes/32/";
const REQUEST = "GET /api/quote-requests/7/";
const BOOK = "POST /api/quotes/32/bookings/";
const SAVED = "GET /api/saved-contacts/";
const SAVE = "POST /api/saved-contacts/";
const SOURCE = "GET /api/bookings/41/";
const CONFIRMED = "GET /api/bookings/1/";
const BOOKED = { id: 1, booking_number: "BK-000042", status: "booked", booked_at: "2026-11-25T15:30:00Z", events: [] };
const COPIED = "Contacts copied from BK-000041. Check them before you book.";

function entry(id: number, label: string, who: typeof DANA) {
  return { id, label, ...who, created_at: "2026-11-20T15:00:00Z" };
}
const WAREHOUSE = entry(5, "Dallas warehouse", DANA);
const DOCK = entry(6, "Atlanta dock", MARCUS);
const ENTRIES = [DOCK, WAREHOUSE]; // the API lists them by label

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

function open(extra: Parameters<typeof setup>[0] = {}) {
  return setup(
    {
      [QUOTE]: () => json(MID_QUOTE),
      [REQUEST]: () => json(DISPLAY_REQUEST),
      [SAVED]: () => json(ENTRIES),
      [BOOK]: () => json(BOOKED, 201),
      [CONFIRMED]: () => json(BOOKED),
      ...extra,
    },
    ["/quotes/32/book"],
  );
}

const shipper = () => screen.findByRole("group", { name: "Shipper contact" });
const receiver = () => screen.findByRole("group", { name: "Receiver contact" });
const field = (scope: HTMLElement, label: string) => within(scope).getByLabelText(label) as HTMLInputElement;
const values = (scope: HTMLElement) => ["Name", "Phone", "Email"].map((l) => field(scope, l).value);
const pick = (scope: HTMLElement, label: string) =>
  fireEvent.change(within(scope).getByLabelText("Saved contacts"), {
    target: { value: String(label === "" ? "" : (ENTRIES.find((e) => e.label === label)?.id ?? "")) },
  });
const instructions = () => screen.getByLabelText("Special instructions (optional)") as HTMLTextAreaElement;
const saveButton = (scope: HTMLElement) => within(scope).getByRole("button", { name: "Save to contacts" });

function typeContact(scope: HTMLElement, who: { name: string; phone: string; email: string }) {
  fireEvent.change(field(scope, "Name"), { target: { value: who.name } });
  fireEvent.change(field(scope, "Phone"), { target: { value: who.phone } });
  fireEvent.change(field(scope, "Email"), { target: { value: who.email } });
}

// Case 10
test("each contact has a labelled choice list of the saved contacts and a Save to contacts button", async () => {
  const { api } = open();
  for (const get of [shipper, receiver]) {
    const scope = await get();
    const list = await within(scope).findByLabelText("Saved contacts");
    expect(within(list).getAllByRole("option").map((o) => o.textContent)).toEqual([
      "Choose a saved contact",
      "Atlanta dock",
      "Dallas warehouse",
    ]);
    expect(saveButton(scope)).toBeTruthy();
  }
  expect(api.count(SAVED)).toBe(1);
});

test("with no saved contacts there is no choice list, but saving is still offered", async () => {
  open({ [SAVED]: () => json([]) });
  const scope = await shipper();
  await waitFor(() => expect(saveButton(scope)).toBeTruthy());
  expect(within(scope).queryByLabelText("Saved contacts")).toBeNull();
});

test("while the saved contacts load there is no choice list and the form is usable", async () => {
  let release: (r: Response) => void = () => {};
  const { api } = open({ [SAVED]: () => new Promise<Response>((resolve) => (release = resolve)) });
  const scope = await shipper();
  expect(within(scope).queryByLabelText("Saved contacts")).toBeNull();
  typeContact(scope, DANA);
  expect(values(scope)).toEqual([DANA.name, DANA.phone, DANA.email]);
  // Release only once the request has been sent, or `release` is still the empty placeholder.
  await waitFor(() => expect(api.count(SAVED)).toBe(1));
  await act(async () => release(json(ENTRIES)));
  expect(await within(scope).findByLabelText("Saved contacts")).toBeTruthy();
  expect(api.count(SAVED)).toBe(1);
});

// Case 11
test("choosing a saved contact fills that contact's three fields and nothing else", async () => {
  open();
  const a = await shipper();
  const b = await receiver();
  fireEvent.change(instructions(), { target: { value: "Call ahead" } });
  typeContact(b, { name: "Keep Me", phone: "111-555-0100", email: "keep@example.com" });
  await within(a).findByLabelText("Saved contacts");
  pick(a, "Dallas warehouse");
  expect(values(a)).toEqual([DANA.name, DANA.phone, DANA.email]);
  expect(values(b)).toEqual(["Keep Me", "111-555-0100", "keep@example.com"]);
  expect(instructions().value).toBe("Call ahead");
  expect((within(a).getByLabelText("Saved contacts") as HTMLSelectElement).value).toBe("");
});

test("choosing another replaces them, and the prompt option changes nothing", async () => {
  open();
  const a = await shipper();
  await within(a).findByLabelText("Saved contacts");
  pick(a, "Dallas warehouse");
  pick(a, "Atlanta dock");
  expect(values(a)).toEqual([MARCUS.name, MARCUS.phone, MARCUS.email]);
  pick(a, "");
  expect(values(a)).toEqual([MARCUS.name, MARCUS.phone, MARCUS.email]);
});

test("the receiver's list fills the receiver's fields", async () => {
  open();
  const a = await shipper();
  const b = await receiver();
  await within(b).findByLabelText("Saved contacts");
  pick(b, "Atlanta dock");
  expect(values(b)).toEqual([MARCUS.name, MARCUS.phone, MARCUS.email]);
  expect(values(a)).toEqual(["", "", ""]);
});

test("choosing removes the messages under that contact's fields and leaves the other contact's", async () => {
  open();
  const a = await shipper();
  const b = await receiver();
  await within(a).findByLabelText("Saved contacts");
  fireEvent.click(screen.getByRole("button", { name: "Book for $221.76" }));
  expect(within(a).getAllByText("Enter a name.").length).toBeGreaterThan(0);
  pick(a, "Dallas warehouse");
  expect(within(a).queryByText("Enter a name.")).toBeNull();
  expect(within(b).queryByText("Enter a name.")).not.toBeNull();
});

test("choosing leaves the copied-from note and the pointer alone", async () => {
  saveContactSource(SHIPPER, 41, new Date());
  open({ [SOURCE]: () => json({ ...BOOKING, id: 41, booking_number: "BK-000041" }) });
  expect(await screen.findByText(COPIED)).toBeTruthy();
  const a = await shipper();
  pick(a, "Atlanta dock");
  expect(values(a)).toEqual([MARCUS.name, MARCUS.phone, MARCUS.email]);
  expect(screen.queryByText(COPIED)).not.toBeNull();
  expect(loadContactSource(SHIPPER, new Date())).toBe(41);
});

test("the booking is sent with the values that were chosen", async () => {
  const { api } = open();
  const a = await shipper();
  const b = await receiver();
  await within(a).findByLabelText("Saved contacts");
  pick(a, "Dallas warehouse");
  pick(b, "Atlanta dock");
  fireEvent.click(screen.getByRole("button", { name: "Book for $221.76" }));
  await waitFor(() => expect(api.count(BOOK)).toBe(1));
  expect(api.last(BOOK)).toEqual({ shipper_contact: DANA, receiver_contact: MARCUS });
});

// Case 12
test("Save to contacts asks for a label, sends the fields as typed with it, and adds the entry to both lists", async () => {
  const { api } = open({
    [SAVE]: () => json(entry(9, "Chicago office", { name: "Dee Cole", phone: "312-555-0111", email: "dee@example.com" }), 201),
  });
  const a = await shipper();
  const b = await receiver();
  await within(a).findByLabelText("Saved contacts");
  typeContact(a, { name: "Dee Cole", phone: "(312) 555-0111", email: "dee@example.com" });
  fireEvent.click(saveButton(a));
  expect(api.count(SAVE)).toBe(0);
  fireEvent.change(within(a).getByLabelText("Label"), { target: { value: "Chicago office" } });
  fireEvent.click(within(a).getByRole("button", { name: "Save" }));
  await waitFor(() => expect(api.count(SAVE)).toBe(1));
  expect(api.last(SAVE)).toEqual({
    label: "Chicago office",
    name: "Dee Cole",
    phone: "(312) 555-0111",
    email: "dee@example.com",
  });
  expect(await within(a).findByText("Saved as Chicago office.")).toBeTruthy();
  expect(within(a).queryByLabelText("Label")).toBeNull();
  expect(values(a)).toEqual(["Dee Cole", "(312) 555-0111", "dee@example.com"]);
  for (const scope of [a, b]) {
    const labels = within(within(scope).getByLabelText("Saved contacts")).getAllByRole("option").map((o) => o.textContent);
    expect(labels).toEqual(["Choose a saved contact", "Atlanta dock", "Chicago office", "Dallas warehouse"]);
  }
});

test("the first saved contact makes the choice list appear", async () => {
  open({ [SAVED]: () => json([]), [SAVE]: () => json(WAREHOUSE, 201) });
  const a = await shipper();
  const b = await receiver();
  typeContact(a, DANA);
  fireEvent.click(await within(a).findByRole("button", { name: "Save to contacts" }));
  fireEvent.change(within(a).getByLabelText("Label"), { target: { value: "Dallas warehouse" } });
  fireEvent.click(within(a).getByRole("button", { name: "Save" }));
  expect(await within(b).findByLabelText("Saved contacts")).toBeTruthy();
});

test("Cancel closes the label field without a request", async () => {
  const { api } = open();
  const a = await shipper();
  await within(a).findByLabelText("Saved contacts");
  fireEvent.click(saveButton(a));
  fireEvent.click(within(a).getByRole("button", { name: "Cancel" }));
  expect(within(a).queryByLabelText("Label")).toBeNull();
  expect(api.count(SAVE)).toBe(0);
});

test("the API's message for the label shows beside the label and the field stays open", async () => {
  open({ [SAVE]: () => json({ label: ["You already have a contact with this label."] }, 400) });
  const a = await shipper();
  await within(a).findByLabelText("Saved contacts");
  typeContact(a, DANA);
  fireEvent.click(saveButton(a));
  fireEvent.change(within(a).getByLabelText("Label"), { target: { value: "Dallas warehouse" } });
  fireEvent.click(within(a).getByRole("button", { name: "Save" }));
  expect(await within(a).findByText("You already have a contact with this label.")).toBeTruthy();
  expect((within(a).getByLabelText("Label") as HTMLInputElement).value).toBe("Dallas warehouse");
  expect(values(a)).toEqual([DANA.name, DANA.phone, DANA.email]);
});

test("the API's message for a phone shows beside that contact's Phone field", async () => {
  open({ [SAVE]: () => json({ phone: ["Enter a 10-digit US phone number, for example 972-555-0142."] }, 400) });
  const a = await shipper();
  const b = await receiver();
  await within(a).findByLabelText("Saved contacts");
  typeContact(a, { ...DANA, phone: "12345" });
  fireEvent.click(saveButton(a));
  fireEvent.change(within(a).getByLabelText("Label"), { target: { value: "Bad phone" } });
  fireEvent.click(within(a).getByRole("button", { name: "Save" }));
  const message = await within(a).findByText("Enter a 10-digit US phone number, for example 972-555-0142.");
  expect(message.closest(".field")?.querySelector("input")).toBe(field(a, "Phone"));
  expect(within(b).queryByText(/10-digit/)).toBeNull();
  expect(field(a, "Phone").value).toBe("12345");
});

test("a message about the whole contact (the 50-entry limit) shows by the Save button", async () => {
  open({ [SAVE]: () => json({ non_field_errors: ["You can save up to 50 contacts."] }, 400) });
  const a = await shipper();
  await within(a).findByLabelText("Saved contacts");
  typeContact(a, DANA);
  fireEvent.click(saveButton(a));
  fireEvent.change(within(a).getByLabelText("Label"), { target: { value: "One more" } });
  fireEvent.click(within(a).getByRole("button", { name: "Save" }));
  expect(await within(a).findByText("You can save up to 50 contacts.")).toBeTruthy();
});

test("a blank label is sent and the API's answer is shown", async () => {
  const { api } = open({ [SAVE]: () => json({ label: ["Enter a label."] }, 400) });
  const a = await shipper();
  await within(a).findByLabelText("Saved contacts");
  typeContact(a, DANA);
  fireEvent.click(saveButton(a));
  fireEvent.click(within(a).getByRole("button", { name: "Save" }));
  expect(await within(a).findByText("Enter a label.")).toBeTruthy();
  expect(api.count(SAVE)).toBe(1);
});

test("Enter in the label field saves once and does not book", async () => {
  const { api } = open({ [SAVE]: () => json(WAREHOUSE, 201) });
  const a = await shipper();
  await within(a).findByLabelText("Saved contacts");
  typeContact(a, DANA);
  typeContact(await receiver(), MARCUS);
  fireEvent.click(saveButton(a));
  const label = within(a).getByLabelText("Label");
  fireEvent.change(label, { target: { value: "Dallas warehouse" } });
  // fireEvent returns false when the key's own action (sending the booking form) was cancelled.
  expect(fireEvent.keyDown(label, { key: "Enter" })).toBe(false);
  await waitFor(() => expect(api.count(SAVE)).toBe(1));
  expect(api.count(BOOK)).toBe(0);
});

test("saving from the receiver sends the receiver's fields and shows the API's messages beside the receiver's fields", async () => {
  const { api } = open({
    [SAVE]: () => json({ phone: ["Enter a 10-digit US phone number, for example 972-555-0142."] }, 400),
  });
  const a = await shipper();
  const b = await receiver();
  await within(b).findByLabelText("Saved contacts");
  typeContact(a, DANA);
  typeContact(b, { ...MARCUS, phone: "12345" });
  fireEvent.click(saveButton(b));
  fireEvent.change(within(b).getByLabelText("Label"), { target: { value: "Bad phone" } });
  fireEvent.click(within(b).getByRole("button", { name: "Save" }));
  const message = await within(b).findByText("Enter a 10-digit US phone number, for example 972-555-0142.");
  expect(message.closest(".field")?.querySelector("input")).toBe(field(b, "Phone"));
  expect(within(a).queryByText(/10-digit/)).toBeNull();
  expect(api.last(SAVE)).toEqual({ label: "Bad phone", name: MARCUS.name, phone: "12345", email: MARCUS.email });
});

test("pressing Save twice sends one request", async () => {
  let release: (r: Response) => void = () => {};
  const { api } = open({ [SAVE]: () => new Promise<Response>((resolve) => (release = resolve)) });
  const a = await shipper();
  await within(a).findByLabelText("Saved contacts");
  typeContact(a, DANA);
  fireEvent.click(saveButton(a));
  fireEvent.change(within(a).getByLabelText("Label"), { target: { value: "Dallas warehouse" } });
  const save = within(a).getByRole("button", { name: "Save" });
  fireEvent.click(save);
  fireEvent.click(save);
  await waitFor(() => expect(api.count(SAVE)).toBe(1));
  await act(async () => release(json(WAREHOUSE, 201)));
  expect(api.count(SAVE)).toBe(1);
});

// Case 13
test("saving a contact does not book and leaves the copied-from note and the pointer alone", async () => {
  saveContactSource(SHIPPER, 41, new Date());
  const { api } = open({
    [SOURCE]: () => json({ ...BOOKING, id: 41, booking_number: "BK-000041" }),
    [SAVE]: () => json(WAREHOUSE, 201),
  });
  expect(await screen.findByText(COPIED)).toBeTruthy();
  const a = await shipper();
  fireEvent.click(saveButton(a));
  fireEvent.change(within(a).getByLabelText("Label"), { target: { value: "Dallas warehouse" } });
  fireEvent.click(within(a).getByRole("button", { name: "Save" }));
  await within(a).findByText("Saved as Dallas warehouse.");
  expect(api.count(BOOK)).toBe(0);
  expect(screen.queryByText(COPIED)).not.toBeNull();
  expect(loadContactSource(SHIPPER, new Date())).toBe(41);
});

// Case 15
test("when the saved contacts cannot be loaded there is a short note and booking still works", async () => {
  const { api } = open({ [SAVED]: () => json({}, 500) });
  const a = await shipper();
  const b = await receiver();
  expect(await screen.findByText("We could not load your saved contacts.")).toBeTruthy();
  expect(within(a).queryByLabelText("Saved contacts")).toBeNull();
  typeContact(a, DANA);
  typeContact(b, MARCUS);
  fireEvent.click(screen.getByRole("button", { name: "Book for $221.76" }));
  await waitFor(() => expect(api.count(BOOK)).toBe(1));
});

test("a failed save shows a message beside the button, keeps what was typed and changes no list", async () => {
  open({ [SAVE]: () => json({}, 500) });
  const a = await shipper();
  const b = await receiver();
  await within(a).findByLabelText("Saved contacts");
  typeContact(a, DANA);
  fireEvent.click(saveButton(a));
  fireEvent.change(within(a).getByLabelText("Label"), { target: { value: "Dallas warehouse" } });
  fireEvent.click(within(a).getByRole("button", { name: "Save" }));
  expect(await within(a).findByText("We could not save this contact. Try again.")).toBeTruthy();
  expect(values(a)).toEqual([DANA.name, DANA.phone, DANA.email]);
  expect(within(within(b).getByLabelText("Saved contacts")).getAllByRole("option")).toHaveLength(3);
  expect(within(a).getByLabelText("Label")).toBeTruthy();
});

test("a lost connection while saving is the same message", async () => {
  open({
    [SAVE]: () => {
      throw new Error("offline");
    },
  });
  const a = await shipper();
  await within(a).findByLabelText("Saved contacts");
  typeContact(a, DANA);
  fireEvent.click(saveButton(a));
  fireEvent.change(within(a).getByLabelText("Label"), { target: { value: "Dallas warehouse" } });
  fireEvent.click(within(a).getByRole("button", { name: "Save" }));
  expect(await within(a).findByText("We could not save this contact. Try again.")).toBeTruthy();
});

test("pressing Enter twice while a save is on its way saves once", async () => {
  let answer: (r: Response) => void = () => {};
  const { api } = open({
    [SAVE]: () => new Promise<Response>((resolve) => (answer = resolve)),
  });
  const a = await shipper();
  await within(a).findByLabelText("Saved contacts");
  typeContact(a, DANA);
  fireEvent.click(saveButton(a));
  const label = within(a).getByLabelText("Label");
  fireEvent.change(label, { target: { value: "Dallas warehouse" } });
  fireEvent.keyDown(label, { key: "Enter" });
  fireEvent.keyDown(label, { key: "Enter" });
  await waitFor(() => expect(api.count(SAVE)).toBe(1));
  await act(async () => answer(json(entry(9, "Dallas warehouse", DANA), 201)));
  expect(await within(a).findByText("Saved as Dallas warehouse.")).toBeTruthy();
  expect(api.count(SAVE)).toBe(1);
});
