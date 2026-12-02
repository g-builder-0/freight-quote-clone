// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, expect, test } from "vitest";
import StepBar from "./StepBar";
import { stepIndex } from "./steps";

afterEach(cleanup);

const show = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <StepBar />
    </MemoryRouter>,
  );

const items = () => within(screen.getByRole("navigation", { name: "Progress" })).getAllByRole("listitem");
const labels = () => items().map((item) => item.querySelector(".step-label")?.textContent);
const current = () => items().map((item) => item.getAttribute("aria-current"));

// Slice 7 example 5
test("the five steps, in order, with the current one marked", () => {
  show("/");
  expect(labels()).toEqual(["Shipment", "Items", "Quotes", "Book", "Confirmed"]);
  expect(current()).toEqual(["step", null, null, null, null]);
});

test.each([
  ["/", 0],
  ["/items", 1],
  ["/requests/7/quotes", 2],
  ["/quotes/31/book", 3],
  ["/bookings/5", 4],
])("on %s the current step is number %i", (path, index) => {
  show(path);
  expect(current().indexOf("step")).toBe(index);
  expect(current().filter(Boolean)).toHaveLength(1);
  items().forEach((item, i) => {
    expect(item.classList.contains("done")).toBe(i < index);
    expect(item.classList.contains("current")).toBe(i === index);
  });
});

test("earlier steps are announced as done, later ones are not", () => {
  show("/quotes/31/book");
  const text = items().map((item) => item.textContent);
  expect(text[0]).toContain("(done)");
  expect(text[2]).toContain("(done)");
  expect(text[3]).not.toContain("(done)");
  expect(text[4]).not.toContain("(done)");
});

test("the steps are not links", () => {
  show("/requests/7/quotes");
  expect(screen.queryAllByRole("link")).toEqual([]);
});

// Example 6
test("pages that are not steps show no bar", () => {
  for (const path of ["/bookings/5/bill-of-lading", "/bookings/5/labels", "/nowhere", "/items/x"]) {
    cleanup();
    show(path);
    expect(screen.queryByRole("navigation", { name: "Progress" })).toBeNull();
  }
});

test("a trailing slash still finds the step", () => {
  expect(stepIndex("/")).toBe(0);
  show("/items/");
  expect(current().indexOf("step")).toBe(1);
});
