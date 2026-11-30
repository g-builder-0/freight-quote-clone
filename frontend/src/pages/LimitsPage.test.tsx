// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, expect, test, vi } from "vitest";
import App from "../App";

// Test data only: these numbers are made up for the test, not the API's limits.
const limits = {
  unit: {
    weight_lb: { min: 3, max: 7777 },
    length_in: { min: 4, max: 8888 },
    width_in: { min: 5, max: 9999 },
    height_in: { min: 6, max: 6666 },
  },
  text: { special_instructions_max: 111, cancel_reason_max: 222 },
};
const FAILURE_MESSAGE = "We could not load the limits. Please try again.";

function renderApp() {
  render(
    <MemoryRouter initialEntries={["/"]}>
      <App />
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("shows each limit the API returned", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json(limits)));
  renderApp();
  for (const [label, min, max] of [
    ["Weight", 3, 7777],
    ["Length", 4, 8888],
    ["Width", 5, 9999],
    ["Height", 6, 6666],
  ] as const) {
    const row = await screen.findByText(new RegExp(`${label}.*${min}.*${max}`));
    expect(row).toBeTruthy();
  }
});

test("shows a plain message, not the technical error, when the API fails", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ detail: "database exploded" }, { status: 500 })),
  );
  renderApp();
  await screen.findByText(FAILURE_MESSAGE);
  expect(document.body.textContent).not.toMatch(/database exploded|500/);
});

test("shows the same plain message when the network fails", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    }),
  );
  renderApp();
  await waitFor(() => expect(screen.getByText(FAILURE_MESSAGE)).toBeTruthy());
  expect(document.body.textContent).not.toMatch(/Failed to fetch/);
});
