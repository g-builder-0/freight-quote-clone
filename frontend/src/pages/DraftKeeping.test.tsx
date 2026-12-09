// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { loadContactSource, saveContactSource } from "../booking/contactSource";
import { draftKey, loadDraft, saveDraft } from "../form/draft";
import { emptyForm } from "../form/types";
import { json, SHIPPER } from "../test/fakeApi";
import {
  CREATE,
  fillPage1,
  fillSampleItem,
  goToPage2,
  group,
  QUOTES,
  setup,
  type as typeInto,
} from "../test/formHelpers";

process.env.TZ = "America/Chicago";

// Cases 1 to 8 of docs/slices/slice_11_keep_draft_and_book_again.md. "Today" is Tuesday 10
// November 2026, so the tests' pickup date of 16 November is still ahead.
const TODAY = new Date(2026, 10, 10, 12, 0, 0); // local clock parts, so the test does not depend on the time zone
const KEPT = "We kept the details you were typing.";
const KEY = draftKey(SHIPPER);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(TODAY);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// What a reload does: the page goes away, local storage stays, the app starts again.
async function reload(entry = "/") {
  cleanup();
  vi.unstubAllGlobals();
  return setup({}, [entry]);
}

const city = async () =>
  (within(await group("Pickup location")).getByLabelText("City") as HTMLInputElement).value;

// Case 1
test("typing saves a draft for this account, and a form with nothing typed saves none", async () => {
  setup();
  const pickup = await group("Pickup location");
  expect(localStorage.getItem(KEY)).toBeNull();
  typeInto(pickup, "City", "Allen");
  const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
  expect(saved.values.origin.city).toBe("Allen");
  expect(saved.page1Done).toBe(false);
  typeInto(pickup, "City", "");
  expect(localStorage.getItem(KEY)).toBeNull();
});

// Case 2
test("reloading page 1 brings the values back with a note and Start over", async () => {
  setup();
  expect(screen.queryByText(KEPT)).toBeNull();
  await fillPage1();
  expect(screen.queryByText(KEPT)).toBeNull(); // typing is not "restored"

  const { router } = await reload("/");
  expect(await city()).toBe("Allen");
  expect((screen.getByLabelText("Pickup date") as HTMLInputElement).value).toBe("2026-11-16");
  expect(screen.getByText(KEPT)).toBeTruthy();
  expect(screen.getByRole("button", { name: "Start over" })).toBeTruthy();
  expect(router.state.location.pathname).toBe("/");
});

test("reloading the items page brings the items back and stays on that page", async () => {
  setup();
  await goToPage2();
  await fillSampleItem();
  const { router } = await reload("/items");
  const item = await group("Item 1");
  expect((within(item).getByLabelText("Weight") as HTMLInputElement).value).toBe("400");
  expect((within(item).getByLabelText("Description") as HTMLInputElement).value).toBe("Boxed widgets");
  expect(router.state.location.pathname).toBe("/items");
  expect(screen.getByText(KEPT)).toBeTruthy();
});

test("a draft whose page 1 is not finished opens page 1 with its values, not the 'lost' message", async () => {
  setup();
  typeInto(await group("Pickup location"), "City", "Allen");
  const { router } = await reload("/items");
  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  expect(await city()).toBe("Allen");
  expect(screen.queryByText(/were lost/)).toBeNull();
  expect(screen.getByText(KEPT)).toBeTruthy();
  expect(screen.getByText("Check the details on this page, then press Next.")).toBeTruthy();
});

test("the items page with nothing saved still shows the 'lost' message", async () => {
  const { router } = setup({}, ["/items"]);
  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  expect(
    await screen.findByText("Your details were lost when the page reloaded. Please fill in the form again."),
  ).toBeTruthy();
});

// Case 3
test("Start over blanks the form and removes the draft", async () => {
  setup();
  await fillPage1();
  const { router } = await reload("/");
  fireEvent.click(await screen.findByRole("button", { name: "Start over" }));
  expect(await city()).toBe("");
  expect((screen.getByLabelText("Pickup date") as HTMLInputElement).value).toBe("");
  expect(screen.queryByText(KEPT)).toBeNull();
  expect(localStorage.getItem(KEY)).toBeNull();
  expect(router.state.location.pathname).toBe("/");
});

test("Start over on the items page goes back to a blank page 1", async () => {
  setup();
  await goToPage2();
  const { router } = await reload("/items");
  await group("Item 1");
  fireEvent.click(screen.getByRole("button", { name: "Start over" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  expect(await city()).toBe("");
  expect(localStorage.getItem(KEY)).toBeNull();
});

// Case 4
test("another account's draft is not loaded and not touched", async () => {
  const other = "marcus@example.com";
  const values = emptyForm();
  values.origin.city = "Reno";
  saveDraft(other, { values, page1Done: false }, TODAY);
  setup();
  expect(await city()).toBe("");
  typeInto(await group("Pickup location"), "City", "Allen");
  expect(loadDraft(other, TODAY)?.values.origin.city).toBe("Reno");
});

test("Sign out removes this account's draft", async () => {
  setup({ "POST /api/auth/logout/": () => json({}) });
  await fillPage1();
  expect(localStorage.getItem(KEY)).not.toBeNull();
  fireEvent.click(await screen.findByRole("button", { name: "Sign out" }));
  await screen.findByRole("heading", { name: "Sign in" });
  expect(localStorage.getItem(KEY)).toBeNull();
});

test("a session that expires while typing keeps the draft for when they sign back in", async () => {
  const { router } = setup({ [CREATE]: () => json({ detail: "Sign in to continue." }, 401) });
  await goToPage2();
  await fillSampleItem();
  fireEvent.click(screen.getByRole("button", { name: "Get quotes" }));
  await screen.findByRole("heading", { name: "Sign in" });
  expect(router.state.location.pathname).toBe("/sign-in");
  expect(JSON.parse(localStorage.getItem(KEY) ?? "null").values.items[0].weight).toBe("400");
});

// Case 5
test("a draft older than 7 days is ignored; a past pickup date is blanked and the rest kept", async () => {
  const old = emptyForm();
  old.origin.city = "Reno";
  saveDraft(SHIPPER, { values: old, page1Done: false }, new Date(2026, 10, 2, 12, 0, 0));
  setup();
  expect(await city()).toBe("");
  expect(localStorage.getItem(KEY)).toBeNull();

  cleanup();
  const past = emptyForm();
  past.origin.city = "Reno";
  past.pickupDate = "2026-11-09";
  saveDraft(SHIPPER, { values: past, page1Done: false }, TODAY);
  setup();
  expect(await city()).toBe("Reno");
  expect((screen.getByLabelText("Pickup date") as HTMLInputElement).value).toBe("");
});

// Case 6
test("a damaged draft is ignored and removed, and the form opens blank without an error", async () => {
  localStorage.setItem(KEY, "{oops");
  setup();
  expect(await city()).toBe("");
  expect(screen.queryByText(KEPT)).toBeNull();
  expect(localStorage.getItem(KEY)).toBeNull();
});

// Case 7
test("when local storage cannot be used, the form works as before", async () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("full");
  });
  setup();
  await fillPage1();
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  await group("Item 1");
  expect(screen.queryByText(/could not/i)).toBeNull();
});

// Case 8
test("a successful request removes the draft", async () => {
  const { router } = setup();
  await goToPage2();
  await fillSampleItem();
  expect(localStorage.getItem(KEY)).not.toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Get quotes" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/requests/7/quotes"));
  expect(localStorage.getItem(KEY)).toBeNull();
});

test("a failed send keeps the draft, so a lost connection loses nothing", async () => {
  const { router } = setup({ [CREATE]: () => json({}, 500) });
  await goToPage2();
  await fillSampleItem();
  fireEvent.click(screen.getByRole("button", { name: "Get quotes" }));
  await screen.findByText("We could not send your request right now. Please try again.");
  expect(router.state.location.pathname).toBe("/items");
  expect(JSON.parse(localStorage.getItem(KEY) ?? "null").values.items[0].weight).toBe("400");

  cleanup();
  vi.unstubAllGlobals();
  setup({ [QUOTES]: () => json({}, 500) });
  expect(await city()).toBe("Allen");
});

// Case 9 of docs/slices/slice_12_contacts_on_repeat_booking.md: the pointer to a booking whose
// contacts will be copied follows the draft's lifecycle, except that creating quotes keeps it.
test("creating quotes removes the draft but keeps the pointer, which the booking page needs", async () => {
  saveContactSource(SHIPPER, 41, TODAY);
  const { router } = setup();
  await goToPage2();
  await fillSampleItem();
  fireEvent.click(screen.getByRole("button", { name: "Get quotes" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/requests/7/quotes"));
  expect(localStorage.getItem(KEY)).toBeNull();
  expect(loadContactSource(SHIPPER, TODAY)).toBe(41);
});

test("a failed send keeps the pointer", async () => {
  saveContactSource(SHIPPER, 41, TODAY);
  setup({ [CREATE]: () => json({}, 500) });
  await goToPage2();
  await fillSampleItem();
  fireEvent.click(screen.getByRole("button", { name: "Get quotes" }));
  await screen.findByText("We could not send your request right now. Please try again.");
  expect(loadContactSource(SHIPPER, TODAY)).toBe(41);
});

test("Start over removes the pointer along with the draft", async () => {
  saveContactSource(SHIPPER, 41, TODAY);
  setup();
  await fillPage1();
  await reload("/");
  fireEvent.click(await screen.findByRole("button", { name: "Start over" }));
  await city();
  expect(loadContactSource(SHIPPER, TODAY)).toBeNull();
});

test("Sign out removes the pointer, and another account's pointer is not touched", async () => {
  saveContactSource(SHIPPER, 41, TODAY);
  saveContactSource("marcus@example.com", 9, TODAY);
  setup({ "POST /api/auth/logout/": () => json({}) });
  await fillPage1();
  fireEvent.click(await screen.findByRole("button", { name: "Sign out" }));
  await screen.findByRole("heading", { name: "Sign in" });
  expect(loadContactSource(SHIPPER, TODAY)).toBeNull();
  expect(loadContactSource("marcus@example.com", TODAY)).toBe(9);
});

test("a session that expires keeps the pointer for when they sign back in", async () => {
  saveContactSource(SHIPPER, 41, TODAY);
  setup({ [CREATE]: () => json({ detail: "Sign in to continue." }, 401) });
  await goToPage2();
  await fillSampleItem();
  fireEvent.click(screen.getByRole("button", { name: "Get quotes" }));
  await screen.findByRole("heading", { name: "Sign in" });
  expect(loadContactSource(SHIPPER, TODAY)).toBe(41);
});
