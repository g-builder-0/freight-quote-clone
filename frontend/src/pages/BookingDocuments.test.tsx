// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import JsBarcode from "jsbarcode";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { json } from "../test/fakeApi";
import { setup } from "../test/formHelpers";
import { BILL_OF_LADING, BOOKING, CANCELLED_BOOKING, LABELS } from "../test/bookingData";
import { NOW } from "../test/quoteData";

process.env.TZ = "America/Chicago";

const BOOKING_GET = "GET /api/bookings/1/";
const BOL = "GET /api/bookings/1/bill-of-lading/";
const LABELS_GET = "GET /api/bookings/1/labels/";

let print: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(NOW));
  print = vi.fn();
  vi.stubGlobal("print", print);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

type Routes = Parameters<typeof setup>[0];

function openBol(extra: Routes = {}) {
  return setup(
    {
      [BOOKING_GET]: () => json(BOOKING),
      [BOL]: () => json(BILL_OF_LADING),
      ...extra,
    },
    ["/bookings/1/bill-of-lading"],
  );
}

function openLabels(extra: Routes = {}) {
  return setup(
    {
      [BOOKING_GET]: () => json(BOOKING),
      [LABELS_GET]: () => json({ labels: LABELS }),
      ...extra,
    },
    ["/bookings/1/labels"],
  );
}

const pageStyle = () =>
  Array.from(document.querySelectorAll("style")).map((s) => s.textContent ?? "").join("\n");

// 13
test("the bill of lading reads the booking and the document and shows no site header", async () => {
  const { api } = openBol();
  await screen.findByText("Loading the bill of lading…");
  await screen.findByRole("heading", { name: "Bill of lading" });
  expect(api.calls.map((c) => `${c.method} ${c.path}`).filter((c) => c !== "GET /api/limits/" && c !== "GET /api/auth/me/").sort()).toEqual(
    [BOOKING_GET, BOL].sort(),
  );
  expect(screen.queryByText("Freight Quote Clone")).toBeNull();
});

test("the bill of lading shows every part of the document and no price", async () => {
  openBol();
  const doc = await screen.findByRole("article", { name: "Bill of lading BK-000001" });
  const text = doc.textContent ?? "";
  expect(text).toContain("BK-000001");
  expect(text).toContain("Wed Nov 25"); // booking date
  expect(text).toContain("Mon Nov 30"); // pickup date
  expect(text).toContain("Mid");
  const shipper = within(doc).getByRole("group", { name: "Shipper" });
  for (const part of [
    "Dana Whitfield",
    "2200 Commerce Park Way",
    "Allen, TX 75002",
    "972-555-0142",
    "dana.whitfield@example.com",
  ]) {
    expect(shipper.textContent).toContain(part);
  }
  const consignee = within(doc).getByRole("group", { name: "Consignee" });
  for (const part of [
    "Marcus Bell",
    "418 Magnolia Ridge Dr SE",
    "Atlanta, GA 30301",
    "404-555-0178",
    "marcus.bell@example.com",
  ]) {
    expect(consignee.textContent).toContain(part);
  }
  const rows = within(within(doc).getByRole("table")).getAllByRole("row");
  expect(rows).toHaveLength(3); // header and two units
  expect(rows[1].textContent).toContain("Pallet");
  expect(rows[1].textContent).toContain("Ceramic floor tiles, boxed");
  expect(rows[1].textContent).toContain("55");
  expect(rows[1].textContent).toContain("1,200 lb");
  expect(rows[1].textContent).toContain("48 × 40 × 48 in");
  expect(rows[2].textContent).toContain("Crate");
  expect(rows[2].textContent).toContain("Rack-mount network switches");
  expect(text).toContain("1,600 lb"); // total weight
  expect(text).toContain("Liftgate");
  expect(text).toContain("Call receiver 30 minutes before delivery.");
  expect(text).toContain("Shipper signature");
  expect(text).toContain("Driver signature");
  expect(text).not.toMatch(/\$|913\.85/);
  expect(screen.queryByText("Cancelled. Do not ship on this document.")).toBeNull();
});

test("Print opens the browser's print and Back to booking returns to the confirmation", async () => {
  const { router } = openBol();
  await screen.findByRole("heading", { name: "Bill of lading" });
  fireEvent.click(screen.getByRole("button", { name: "Print" }));
  expect(print).toHaveBeenCalledTimes(1);
  expect(pageStyle()).toMatch(/@page\s*\{[^}]*size:\s*letter/);
  fireEvent.click(screen.getByRole("link", { name: "Back to booking" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/bookings/1"));
});

test("a cancelled booking's bill of lading carries the cancelled banner", async () => {
  openBol({ [BOOKING_GET]: () => json(CANCELLED_BOOKING) });
  await screen.findByRole("heading", { name: "Bill of lading" });
  expect(screen.getByText("Cancelled. Do not ship on this document.")).toBeTruthy();
});

// 17 (documents)
test("a bill of lading that cannot be loaded says so and Try again reads it again", async () => {
  let reads = 0;
  const { api } = openBol({
    [BOL]: () => {
      reads += 1;
      return reads === 1 ? json({ detail: "boom" }, 500) : json(BILL_OF_LADING);
    },
  });
  await screen.findByText("We could not load the bill of lading. Please try again.");
  expect(screen.queryByText("boom")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByRole("heading", { name: "Bill of lading" });
  expect(api.count(BOL)).toBe(2);
});

test("a bill of lading for an unknown booking offers a new quote", async () => {
  const { router } = openBol({ [BOOKING_GET]: () => json({ detail: "Not found." }, 404) });
  await screen.findByText("We could not find this booking.");
  fireEvent.click(screen.getByRole("link", { name: "Start a new quote" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
});

// 14
test("the labels page reads the booking, then the labels, and shows no site header", async () => {
  const { api } = openLabels();
  await screen.findByText("Loading the labels…");
  await screen.findAllByRole("article");
  expect(api.calls.map((c) => `${c.method} ${c.path}`).filter((c) => c !== "GET /api/limits/" && c !== "GET /api/auth/me/")).toEqual([
    BOOKING_GET,
    LABELS_GET,
  ]);
  expect(screen.queryByText("Freight Quote Clone")).toBeNull();
});

test("there is one label for each unit, each with what the API gives", async () => {
  openLabels();
  const labels = await screen.findAllByRole("article");
  expect(labels).toHaveLength(7);
  const third = screen.getByRole("article", { name: "Label 3 of 7" });
  const text = third.textContent ?? "";
  for (const part of [
    "BK-000001",
    "3 of 7",
    "Dana Whitfield",
    "Allen, TX",
    "Elena Ortiz",
    "Los Angeles, CA",
    "90001",
    "Cheap and Slow",
    "Mon Dec 7",
    "Pallet",
    "400 lb",
    "Class 70",
    "Packaged hardware fasteners",
    "BK-000001-03-07",
  ]) {
    expect(text).toContain(part);
  }
  const last = screen.getByRole("article", { name: "Label 7 of 7" }).textContent ?? "";
  expect(last).toContain("Drum");
  expect(last).toContain("150 lb");
  expect(last).toContain("Class 150");
  expect(last).toContain("BK-000001-07-07");
});

test("the barcode is drawn from the API's own string as a Code 128 barcode", async () => {
  const odd = { ...LABELS[0], barcode: "TEST-STRING-9" }; // unlike the booking-unit-total pattern
  openLabels({ [LABELS_GET]: () => json({ labels: [odd] }) });
  const label = await screen.findByRole("article", { name: "Label 1 of 7" });
  const drawn = label.querySelector("svg");
  expect(drawn).not.toBeNull();
  const reference = (text: string) => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    JsBarcode(svg, text, { format: "CODE128", displayValue: false, width: 2, height: 60, margin: 0 });
    return svg.innerHTML;
  };
  // The barcode is drawn in an effect after the label shows, so wait for it.
  await waitFor(() => expect(drawn?.innerHTML).toBe(reference("TEST-STRING-9")));
  expect(drawn?.innerHTML).not.toBe(reference("BK-000001-01-07"));
  expect(within(label).getByText("TEST-STRING-9")).toBeTruthy();
});

test("the labels page asks for 4 by 6 inch pages and Print opens the browser's print", async () => {
  openLabels();
  await screen.findAllByRole("article");
  expect(pageStyle()).toMatch(/@page\s*\{[^}]*size:\s*4in 6in/);
  fireEvent.click(screen.getByRole("button", { name: "Print" }));
  expect(print).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("link", { name: "Back to booking" }).getAttribute("href")).toBe(
    "/bookings/1",
  );
});

test("a cancelled booking has no labels and the labels are never requested", async () => {
  const { api } = openLabels({ [BOOKING_GET]: () => json(CANCELLED_BOOKING) });
  await screen.findByText("No labels for a cancelled booking.");
  expect(screen.getByRole("link", { name: "Back to booking" })).toBeTruthy();
  expect(screen.queryByRole("article")).toBeNull();
  expect(api.count(LABELS_GET)).toBe(0);
});

// 17 (labels)
test("labels that cannot be loaded say so and Try again reads them again", async () => {
  let reads = 0;
  const { api } = openLabels({
    [LABELS_GET]: () => {
      reads += 1;
      return reads === 1 ? json({ detail: "boom" }, 500) : json({ labels: LABELS });
    },
  });
  await screen.findByText("We could not load the labels. Please try again.");
  expect(screen.queryByText("boom")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findAllByRole("article");
  expect(api.count(LABELS_GET)).toBe(2);
});

test("labels for an unknown booking offer a new quote", async () => {
  openLabels({ [BOOKING_GET]: () => json({ detail: "Not found." }, 404) });
  await screen.findByText("We could not find this booking.");
  expect(screen.getByRole("link", { name: "Start a new quote" }).getAttribute("href")).toBe("/");
});
