// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, expect, test, vi } from "vitest";
import App from "../App";
import { fakeApi, json, limitsBody, type Handler } from "../test/fakeApi";

process.env.TZ = "America/Chicago";

// Cases 14 to 16 of docs/slices/slice_15_saved_contacts.md.
const LIST = "GET /api/saved-contacts/";
const ADD = "POST /api/saved-contacts/";
const CHANGE = "PUT /api/saved-contacts/5/";
const REMOVE = "DELETE /api/saved-contacts/5/";
const SIGNED_OUT = () => json({ detail: "Sign in to continue." }, 401);

const WAREHOUSE = { id: 5, label: "Dallas warehouse", name: "Dana Cole", phone: "214-555-0101", email: "dana@example.com", created_at: "2026-11-20T15:00:00Z" };
const DOCK = { id: 6, label: "Atlanta dock", name: "Marcus Bell", phone: "404-555-0178", email: "marcus.bell@example.com", created_at: "2026-11-21T15:00:00Z" };

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function open(routes: Record<string, Handler>, entry = "/contacts") {
  const api = fakeApi(routes);
  vi.stubGlobal("fetch", vi.fn(api.fetch));
  const router = createMemoryRouter([{ path: "*", element: <App /> }], { initialEntries: [entry] });
  render(<RouterProvider router={router} />);
  return { api, router };
}

const field = (scope: HTMLElement, label: string) => within(scope).getByLabelText(label) as HTMLInputElement;
const fill = (scope: HTMLElement, values: Record<string, string>) => {
  for (const [label, value] of Object.entries(values)) fireEvent.change(field(scope, label), { target: { value } });
};

// Case 14
test("the header has a My contacts link that opens the page", async () => {
  const { router } = open(
    { "GET /api/limits/": () => json(limitsBody), [LIST]: () => json([WAREHOUSE]), "GET /api/bookings/": () => json({ count: 0, next: null, previous: null, results: [] }) },
    "/shipments",
  );
  const link = (await screen.findByRole("link", { name: "My contacts" })) as HTMLAnchorElement;
  expect(link.closest("header")).not.toBeNull();
  fireEvent.click(link);
  expect(await screen.findByRole("heading", { name: "My contacts" })).toBeTruthy();
  expect(router.state.location.pathname).toBe("/contacts");
  expect(screen.queryByRole("navigation", { name: "Progress" })).toBeNull();
});

test("the page lists each entry's label, name, phone and email in the order the API gave", async () => {
  open({ [LIST]: () => json([DOCK, WAREHOUSE]) });
  await screen.findByText("Atlanta dock");
  const rows = screen.getAllByRole("listitem");
  expect(rows.map((r) => within(r).getByText(/^(Atlanta dock|Dallas warehouse)$/).textContent)).toEqual(["Atlanta dock", "Dallas warehouse"]);
  const first = within(rows[0]);
  expect(first.getByText("Marcus Bell")).toBeTruthy();
  expect(first.getByText("404-555-0178")).toBeTruthy();
  expect(first.getByText("marcus.bell@example.com")).toBeTruthy();
});

test("with no entries the page says so and offers to add one", async () => {
  open({ [LIST]: () => json([]) });
  expect(await screen.findByText(/You have no saved contacts yet/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "Add contact" })).toBeTruthy();
});

test("adding sends the four fields as typed, then lists the entry in label order and closes the form", async () => {
  const added = { ...DOCK, id: 9, label: "Chicago office" };
  const { api } = open({ [LIST]: () => json([DOCK, WAREHOUSE]), [ADD]: () => json(added, 201) });
  await screen.findByText("Atlanta dock");
  fireEvent.click(screen.getByRole("button", { name: "Add contact" }));
  const form = screen.getByRole("form", { name: "Add a contact" });
  fill(form, { Label: "Chicago office", Name: "Marcus Bell", Phone: "(404) 555-0178", Email: "marcus.bell@example.com" });
  fireEvent.click(within(form).getByRole("button", { name: "Save" }));
  await waitFor(() => expect(api.count(ADD)).toBe(1));
  expect(api.last(ADD)).toEqual({ label: "Chicago office", name: "Marcus Bell", phone: "(404) 555-0178", email: "marcus.bell@example.com" });
  await screen.findByText("Chicago office");
  expect(screen.queryByRole("form", { name: "Add a contact" })).toBeNull();
  expect(screen.getAllByRole("listitem").map((r) => r.querySelector("strong")?.textContent)).toEqual(["Atlanta dock", "Chicago office", "Dallas warehouse"]);
});

test("the API's messages show beside the fields, and what was typed stays", async () => {
  open({
    [LIST]: () => json([]),
    [ADD]: () => json({ label: ["You already have a contact with this label."], email: ["Enter a valid email address."] }, 400),
  });
  fireEvent.click(await screen.findByRole("button", { name: "Add contact" }));
  const form = screen.getByRole("form", { name: "Add a contact" });
  fill(form, { Label: "Acme", Name: "Pat", Phone: "214-555-0101", Email: "nope" });
  fireEvent.click(within(form).getByRole("button", { name: "Save" }));
  const labelMessage = await within(form).findByText("You already have a contact with this label.");
  expect(labelMessage.closest(".field")?.querySelector("input")).toBe(field(form, "Label"));
  const emailMessage = within(form).getByText("Enter a valid email address.");
  expect(emailMessage.closest(".field")?.querySelector("input")).toBe(field(form, "Email"));
  expect(field(form, "Email").value).toBe("nope");
});

test("the 50-entry limit message shows in the form", async () => {
  open({ [LIST]: () => json([]), [ADD]: () => json({ non_field_errors: ["You can save up to 50 contacts."] }, 400) });
  fireEvent.click(await screen.findByRole("button", { name: "Add contact" }));
  const form = screen.getByRole("form", { name: "Add a contact" });
  fill(form, { Label: "One more", Name: "Pat", Phone: "214-555-0101", Email: "pat@example.com" });
  fireEvent.click(within(form).getByRole("button", { name: "Save" }));
  expect(await within(form).findByText("You can save up to 50 contacts.")).toBeTruthy();
});

test("editing opens a form with the entry's values, sends all four fields and updates the row", async () => {
  const changed = { ...WAREHOUSE, phone: "214-555-0199" };
  const { api } = open({ [LIST]: () => json([WAREHOUSE]), [CHANGE]: () => json(changed) });
  await screen.findByText("Dallas warehouse");
  fireEvent.click(screen.getByRole("button", { name: "Edit Dallas warehouse" }));
  const form = screen.getByRole("form", { name: "Edit Dallas warehouse" });
  expect(["Label", "Name", "Phone", "Email"].map((l) => field(form, l).value)).toEqual(["Dallas warehouse", "Dana Cole", "214-555-0101", "dana@example.com"]);
  fill(form, { Phone: "214-555-0199" });
  fireEvent.click(within(form).getByRole("button", { name: "Save" }));
  await waitFor(() => expect(api.count(CHANGE)).toBe(1));
  expect(api.last(CHANGE)).toEqual({ label: "Dallas warehouse", name: "Dana Cole", phone: "214-555-0199", email: "dana@example.com" });
  await screen.findByText("214-555-0199");
  expect(screen.queryByRole("form", { name: "Edit Dallas warehouse" })).toBeNull();
});

test("Cancel on an edit changes nothing and sends nothing", async () => {
  const { api } = open({ [LIST]: () => json([WAREHOUSE]) });
  await screen.findByText("Dallas warehouse");
  fireEvent.click(screen.getByRole("button", { name: "Edit Dallas warehouse" }));
  const form = screen.getByRole("form", { name: "Edit Dallas warehouse" });
  fill(form, { Name: "Someone Else" });
  fireEvent.click(within(form).getByRole("button", { name: "Cancel" }));
  expect(screen.queryByRole("form", { name: "Edit Dallas warehouse" })).toBeNull();
  expect(screen.getByText("Dana Cole")).toBeTruthy();
  expect(api.count(CHANGE)).toBe(0);
});

test("delete asks first; Cancel keeps the entry and sends nothing", async () => {
  const { api } = open({ [LIST]: () => json([WAREHOUSE]) });
  await screen.findByText("Dallas warehouse");
  fireEvent.click(screen.getByRole("button", { name: "Delete Dallas warehouse" }));
  expect(screen.getByText("Delete Dallas warehouse? This cannot be undone.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.queryByText(/This cannot be undone/)).toBeNull();
  expect(screen.getByText("Dallas warehouse")).toBeTruthy();
  expect(api.count(REMOVE)).toBe(0);
});

test("confirming delete removes the entry", async () => {
  const { api } = open({ [LIST]: () => json([DOCK, WAREHOUSE]), [REMOVE]: () => new Response(null, { status: 204 }) });
  await screen.findByText("Dallas warehouse");
  fireEvent.click(screen.getByRole("button", { name: "Delete Dallas warehouse" }));
  fireEvent.click(screen.getByRole("button", { name: "Yes, delete" }));
  await waitFor(() => expect(screen.queryByText("Dallas warehouse")).toBeNull());
  expect(api.count(REMOVE)).toBe(1);
  expect(screen.getByText("Atlanta dock")).toBeTruthy();
});

test("an entry that is already gone (404) is taken off the list", async () => {
  open({ [LIST]: () => json([WAREHOUSE]), [REMOVE]: () => json({ detail: "No such record." }, 404) });
  await screen.findByText("Dallas warehouse");
  fireEvent.click(screen.getByRole("button", { name: "Delete Dallas warehouse" }));
  fireEvent.click(screen.getByRole("button", { name: "Yes, delete" }));
  await waitFor(() => expect(screen.queryByText("Dallas warehouse")).toBeNull());
});

test("a failed delete shows a message and keeps the entry", async () => {
  open({ [LIST]: () => json([WAREHOUSE]), [REMOVE]: () => json({}, 500) });
  await screen.findByText("Dallas warehouse");
  fireEvent.click(screen.getByRole("button", { name: "Delete Dallas warehouse" }));
  fireEvent.click(screen.getByRole("button", { name: "Yes, delete" }));
  expect(await screen.findByText("We could not delete this contact. Try again.")).toBeTruthy();
  expect(screen.getByText("Dallas warehouse")).toBeTruthy();
});

test("a failed edit save (500) shows a message and keeps the form open", async () => {
  open({ [LIST]: () => json([WAREHOUSE]), [CHANGE]: () => json({}, 500) });
  await screen.findByText("Dallas warehouse");
  fireEvent.click(screen.getByRole("button", { name: "Edit Dallas warehouse" }));
  const form = screen.getByRole("form", { name: "Edit Dallas warehouse" });
  fireEvent.click(within(form).getByRole("button", { name: "Save" }));
  expect(await within(form).findByText("We could not save this contact. Try again.")).toBeTruthy();
});

// Case 15
test("loading shows the skeleton message; a failed load shows an error with Try again", async () => {
  let answer: (r: Response) => void = () => {};
  let calls = 0;
  const { api } = open({
    [LIST]: () => {
      calls += 1;
      return calls === 1 ? new Promise<Response>((resolve) => (answer = resolve)) : json([WAREHOUSE]);
    },
  });
  expect(await screen.findByText("Loading your contacts…")).toBeTruthy();
  // The loading text shows before the request is sent; wait until it has been, or `answer` is
  // still the empty placeholder and the 500 below is never delivered.
  await waitFor(() => expect(calls).toBe(1));
  await act(async () => answer(json({}, 500)));
  expect(await screen.findByText("We could not load your saved contacts.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByText("Dallas warehouse");
  expect(api.count(LIST)).toBe(2);
});

// Case 16
test("signed out, the page sends the shipper to sign in and back again", async () => {
  let signedIn = false;
  const { router } = open({
    "GET /api/auth/me/": () => (signedIn ? json({ email: "shipper@example.com" }) : SIGNED_OUT()),
    "POST /api/auth/login/": () => {
      signedIn = true;
      return json({ email: "shipper@example.com" });
    },
    [LIST]: () => json([WAREHOUSE]),
  });
  await screen.findByRole("heading", { name: "Sign in" });
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "shipper@example.com" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "correct-horse-battery-9" } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  await screen.findByText("Dallas warehouse");
  expect(router.state.location.pathname).toBe("/contacts");
});
