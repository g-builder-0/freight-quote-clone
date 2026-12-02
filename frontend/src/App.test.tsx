// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, expect, test, vi } from "vitest";
import App from "./App";
import { fakeApi, json, limitsBody } from "./test/fakeApi";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

// Slice 6, case 3: the logo mark is decoration, so the header reads as it did before.
test("the header shows the logo mark, hidden from screen readers, beside the site name", async () => {
  vi.stubGlobal("fetch", vi.fn(fakeApi({ "GET /api/limits/": () => json(limitsBody) }).fetch));
  const router = createMemoryRouter([{ path: "*", element: <App /> }], { initialEntries: ["/"] });
  const { container } = render(<RouterProvider router={router} />);
  await screen.findByRole("group", { name: "Pickup location" });
  const header = container.querySelector("header.site-header");
  expect(header?.textContent?.trim()).toBe("Freight Quote Clone");
  const logo = header?.querySelector("svg.logo");
  expect(logo?.getAttribute("aria-hidden")).toBe("true");
  expect(logo?.getAttribute("focusable")).toBe("false");
});

