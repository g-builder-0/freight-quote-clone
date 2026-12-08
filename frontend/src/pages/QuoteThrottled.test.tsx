// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { draftKey } from "../form/draft";
import { json, SHIPPER } from "../test/fakeApi";
import {
  CLASS_PREVIEW,
  CREATE,
  fillItem,
  fillSampleItem,
  goToPage2,
  group,
  PRICE_PREVIEW,
  QUOTES,
  setup,
} from "../test/formHelpers";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

// What the API sends when a request is limited (Slice 16). The body's own words are deliberately
// different from the message the page shows, which is built from the header.
function limited(retryAfter?: string): Response {
  return Response.json(
    { detail: "Request was throttled." },
    {
      status: 429,
      headers: retryAfter === undefined ? {} : { "Retry-After": retryAfter },
    },
  );
}

const press = () =>
  fireEvent.click(screen.getByRole("button", { name: "Get quotes" }));
const tooFast = (tail: string) =>
  `You are sending requests too fast. Try again in ${tail}`;

// 13
test("a limited quote request: the message names the seconds and nothing is lost", async () => {
  const { api, router } = setup({ [CREATE]: () => limited("12") });
  await goToPage2();
  await fillSampleItem();
  press();
  await screen.findByText(tooFast("12 seconds."));
  expect(router.state.location.pathname).toBe("/items");
  expect(api.count(QUOTES)).toBe(0);
  expect(
    (screen.getByRole("button", { name: "Get quotes" }) as HTMLButtonElement)
      .disabled,
  ).toBe(false);
  const item = await group("Item 1");
  expect(
    (within(item).getByLabelText("Weight") as HTMLInputElement).value,
  ).toBe("400");
  expect(localStorage.getItem(draftKey(SHIPPER))).not.toBeNull();
  expect(document.body.textContent).not.toMatch(/throttled/i);
  expect(screen.queryByText(/could not send your request/i)).toBeNull();
});

test("after the wait, pressing again saves the request and goes on", async () => {
  let attempts = 0;
  const { api, router } = setup({
    [CREATE]: () => (++attempts === 1 ? limited("5") : json({ id: 7 }, 201)),
  });
  await goToPage2();
  await fillSampleItem();
  press();
  await screen.findByText(tooFast("5 seconds."));
  press();
  await waitFor(() =>
    expect(router.state.location.pathname).toBe("/requests/7/quotes"),
  );
  expect(api.count(CREATE)).toBe(2);
  expect(api.count(QUOTES)).toBe(1);
  expect(screen.queryByText(/too fast/)).toBeNull();
});

// 14
test("a limited quotes call: same message, and pressing again does not save a second request", async () => {
  let attempts = 0;
  const { api, router } = setup({
    [QUOTES]: () =>
      ++attempts === 1 ? limited("30") : json({ quotes: [] }, 201),
  });
  await goToPage2();
  await fillSampleItem();
  press();
  await screen.findByText(tooFast("30 seconds."));
  expect(api.count(CREATE)).toBe(1);
  expect(router.state.location.pathname).toBe("/items");
  press();
  await waitFor(() =>
    expect(router.state.location.pathname).toBe("/requests/7/quotes"),
  );
  expect(api.count(CREATE)).toBe(1);
  expect(api.count(QUOTES)).toBe(2);
});

// 15
test("one second is written in the singular", async () => {
  setup({ [CREATE]: () => limited("1") });
  await goToPage2();
  await fillSampleItem();
  press();
  await screen.findByText(tooFast("1 second."));
});

test.each([[undefined], ["abc"], ["0"], ["-5"], ["1.5"], [""]])(
  "a Retry-After of %j is not used: the page says to try in a moment",
  async (value) => {
    setup({ [CREATE]: () => limited(value) });
    await goToPage2();
    await fillSampleItem();
    press();
    await screen.findByText(tooFast("a moment."));
  },
);

// 16
test("a limited class preview is an ordinary failed preview", async () => {
  setup({ [CLASS_PREVIEW]: () => limited("9") });
  await goToPage2();
  const item = await group("Item 1");
  await fillItem(item, {
    Weight: "500",
    Length: "48",
    Width: "40",
    Height: "48",
  });
  await waitFor(
    () =>
      expect(within(item).getByText(/could not suggest a class/i)).toBeTruthy(),
    {
      timeout: 2000,
    },
  );
  expect(document.body.textContent).not.toMatch(/too fast/i);
  expect(
    (screen.getByRole("button", { name: "Get quotes" }) as HTMLButtonElement)
      .disabled,
  ).toBe(false);
});

test("a limited price preview is an ordinary failed preview", async () => {
  setup({ [PRICE_PREVIEW]: () => limited("9") });
  await goToPage2();
  const item = await group("Item 1");
  await fillItem(item, {
    Weight: "200",
    Length: "48",
    Width: "40",
    Height: "40",
  });
  await screen.findByText(
    /could not work out an estimate/i,
    {},
    { timeout: 2000 },
  );
  expect(document.body.textContent).not.toMatch(/too fast/i);
});

// 17
test("other failures keep their own messages", async () => {
  setup({ [CREATE]: () => json({ detail: "boom" }, 500) });
  await goToPage2();
  await fillSampleItem();
  press();
  await screen.findByText(
    "We could not send your request right now. Please try again.",
  );
  expect(document.body.textContent).not.toMatch(/too fast/i);
});
