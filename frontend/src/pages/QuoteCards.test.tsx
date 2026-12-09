// @vitest-environment jsdom
// Slice 21 (docs/slices/slice_21_quote_cards_and_shipment_rows.md): the Book button on a quote card
// and the route written once.
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { json } from "../test/fakeApi";
import { setup } from "../test/formHelpers";
import { DISPLAY_REQUEST, NEWEST_SET, NOW, quote } from "../test/quoteData";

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

function open(quotes: unknown[] = NEWEST_SET) {
  return setup(
    {
      [REQUEST]: () => json(DISPLAY_REQUEST),
      [QUOTES_GET]: () => json({ quotes }),
    },
    ["/requests/7/quotes"],
  );
}

const unbookable = quote({
  id: 41,
  carrier: { code: "mid", name: "Mid" },
  total: "221.76",
  bookable: false,
  not_bookable_reason: "This quote has already been booked.",
});

// 7
test("a bookable card has a Book button that names the quote and goes to the booking page", async () => {
  const { router } = open();
  const book = await screen.findByRole("button", { name: /^Book Mid, \$221\.76$/ });
  fireEvent.click(book);
  expect(router.state.location.pathname).toBe(`/quotes/${NEWEST_SET[1].id}/book`);
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("every bookable card has its own Book button", async () => {
  open();
  await screen.findByText("$188.16");
  expect(screen.getAllByRole("button", { name: /^Book / }).length).toBe(3);
});

// 8
test("a card that cannot be booked keeps its reason and has no Book button", async () => {
  open([unbookable]);
  const card = await screen.findByRole("button", { name: /Mid/ });
  expect(card.textContent).toContain("This quote has already been booked.");
  expect(screen.queryByRole("button", { name: /^Book / })).toBeNull();
});

// 9
test("pressing the card itself still opens the pop-up, and no button sits inside another", async () => {
  open();
  await screen.findByText("$188.16");
  const cardButton = document.querySelector("button.quote-card") as HTMLElement;
  expect(cardButton.querySelector("button")).toBeNull();
  fireEvent.click(cardButton);
  await screen.findByRole("dialog", { name: /Quote details/ });
});

// 10
test("the route is on screen once: both ends with their ZIP codes; the sentence is for screen readers", async () => {
  open();
  const summary = await screen.findByRole("region", { name: "Your shipment" });
  const line = summary.querySelector(".route-line");
  expect(line?.textContent).toContain("Allen, TX");
  expect(line?.textContent).toContain("75002");
  expect(line?.textContent).toContain("Dallas, TX");
  expect(line?.textContent).toContain("75201");
  const sentence = within(summary).getByText("Allen, TX 75002 to Dallas, TX 75201");
  expect(sentence.className).toContain("sr-only");
});
