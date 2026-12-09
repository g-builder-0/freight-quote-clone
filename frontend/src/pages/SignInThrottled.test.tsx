// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, expect, test, vi } from "vitest";
import App from "../App";
import { attemptsMessage } from "../account/messages";
import { fakeApi, json, SHIPPER, type Handler } from "../test/fakeApi";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.cookie = "csrftoken=; expires=Thu, 01 Jan 1970 00:00:00 GMT";
});

const ME = "GET /api/auth/me/";
const LOGIN = "POST /api/auth/login/";
const REGISTER = "POST /api/auth/register/";
const SIGNED_OUT = () => json({ detail: "Sign in to continue." }, 401);

function open(routes: Record<string, Handler>, entry: string) {
  const api = fakeApi(routes);
  vi.stubGlobal("fetch", vi.fn(api.fetch));
  const router = createMemoryRouter([{ path: "*", element: <App /> }], {
    initialEntries: [entry],
  });
  render(<RouterProvider router={router} />);
  return { api, router };
}

// What the API sends when sign-in or registration is limited (Slice 17). The body's own words are
// deliberately different from the message the page shows, which is built from the header.
function limited(retryAfter?: string): Response {
  return Response.json(
    { detail: "Server wording that the page must not show." },
    {
      status: 429,
      headers: retryAfter === undefined ? {} : { "Retry-After": retryAfter },
    },
  );
}

function fill(email: string, password: string) {
  fireEvent.change(screen.getByLabelText("Email"), {
    target: { value: email },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: password },
  });
}
const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));

// 17
test("a limited sign-in: the message names the wait, values are kept, the button works", async () => {
  const { api, router } = open(
    { [ME]: SIGNED_OUT, [LOGIN]: () => limited("37") },
    "/sign-in",
  );
  await screen.findByRole("heading", { name: "Sign in" });
  fill(SHIPPER, "a-good-password-1");
  press("Sign in");
  await screen.findByText("Too many attempts. Try again in 37 seconds.");
  expect(screen.queryByText(/Server wording/)).toBeNull();
  expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe(
    SHIPPER,
  );
  expect((screen.getByLabelText("Password") as HTMLInputElement).value).toBe(
    "a-good-password-1",
  );
  expect(
    (screen.getByRole("button", { name: "Sign in" }) as HTMLButtonElement)
      .disabled,
  ).toBe(false);
  expect(router.state.location.pathname).toBe("/sign-in");
  expect(screen.getByRole("alert").textContent).toBe(
    "Too many attempts. Try again in 37 seconds.",
  );
  expect(api.count(LOGIN)).toBe(1);
});

test("the shipper can press the button again, and a later success signs in", async () => {
  let calls = 0;
  const { router } = open(
    {
      [ME]: SIGNED_OUT,
      [LOGIN]: () => (++calls === 1 ? limited("5") : json({ email: SHIPPER })),
      "GET /api/limits/": () => json({}),
    },
    "/sign-in",
  );
  await screen.findByRole("heading", { name: "Sign in" });
  fill(SHIPPER, "a-good-password-1");
  press("Sign in");
  await screen.findByText("Too many attempts. Try again in 5 seconds.");
  press("Sign in");
  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  expect(calls).toBe(2);
});

test("nothing retries or counts down by itself", async () => {
  vi.useFakeTimers();
  try {
    const { api } = open(
      { [ME]: SIGNED_OUT, [LOGIN]: () => limited("30") },
      "/sign-in",
    );
    await vi.waitFor(() => screen.getByRole("heading", { name: "Sign in" }));
    fill(SHIPPER, "a-good-password-1");
    press("Sign in");
    await vi.waitFor(() =>
      screen.getByText("Too many attempts. Try again in 30 seconds."),
    );
    await vi.advanceTimersByTimeAsync(120_000);
    expect(
      screen.getByText("Too many attempts. Try again in 30 seconds."),
    ).toBeTruthy();
    expect(api.count(LOGIN)).toBe(1);
  } finally {
    vi.useRealTimers();
  }
});

// 18
test("a limited create-account: the same message, values kept, button usable", async () => {
  const { api, router } = open(
    { [ME]: SIGNED_OUT, [REGISTER]: () => limited("1800") },
    "/create-account",
  );
  await screen.findByRole("heading", { name: "Create an account" });
  fill("new@example.com", "a-good-password-1");
  press("Create account");
  await screen.findByText("Too many attempts. Try again in 30 minutes.");
  expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe(
    "new@example.com",
  );
  expect((screen.getByLabelText("Password") as HTMLInputElement).value).toBe(
    "a-good-password-1",
  );
  expect(
    (
      screen.getByRole("button", {
        name: "Create account",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(false);
  expect(router.state.location.pathname).toBe("/create-account");
  expect(api.count(REGISTER)).toBe(1);
});

// 19
test("a 429 without a readable Retry-After says to try in a moment", async () => {
  for (const header of [undefined, "", "soon", "0", "-4", "1.5"]) {
    const { api } = open(
      { [ME]: SIGNED_OUT, [LOGIN]: () => limited(header) },
      "/sign-in",
    );
    await screen.findByRole("heading", { name: "Sign in" });
    fill(SHIPPER, "a-good-password-1");
    press("Sign in");
    await screen.findByText("Too many attempts. Try again in a moment.");
    expect(api.count(LOGIN)).toBe(1);
    cleanup();
  }
});

test("the wording of the wait", () => {
  expect(attemptsMessage(1)).toBe("Too many attempts. Try again in 1 second.");
  expect(attemptsMessage(2)).toBe("Too many attempts. Try again in 2 seconds.");
  expect(attemptsMessage(119)).toBe(
    "Too many attempts. Try again in 119 seconds.",
  );
  expect(attemptsMessage(120)).toBe(
    "Too many attempts. Try again in 2 minutes.",
  );
  expect(attemptsMessage(121)).toBe(
    "Too many attempts. Try again in 3 minutes.",
  );
  expect(attemptsMessage(3598)).toBe(
    "Too many attempts. Try again in 60 minutes.",
  );
  expect(attemptsMessage(null)).toBe(
    "Too many attempts. Try again in a moment.",
  );
});

// 20
test("a 400 still shows the API's message, and a later 429 replaces it", async () => {
  let calls = 0;
  open(
    {
      [ME]: SIGNED_OUT,
      [LOGIN]: () =>
        ++calls === 1
          ? json({ detail: "The email or password is not right." }, 400)
          : limited("9"),
    },
    "/sign-in",
  );
  await screen.findByRole("heading", { name: "Sign in" });
  fill(SHIPPER, "wrong-password-1");
  press("Sign in");
  await screen.findByText("The email or password is not right.");
  press("Sign in");
  await screen.findByText("Too many attempts. Try again in 9 seconds.");
  expect(screen.queryByText("The email or password is not right.")).toBeNull();
});

test("a server error still says something went wrong", async () => {
  open(
    { [ME]: SIGNED_OUT, [LOGIN]: () => json({ detail: "boom" }, 500) },
    "/sign-in",
  );
  await screen.findByRole("heading", { name: "Sign in" });
  fill(SHIPPER, "a-good-password-1");
  press("Sign in");
  await screen.findByText("Something went wrong. Try again.");
});

test("a limited sign-in does not change who is signed in, and the page the shipper came from is kept", async () => {
  let calls = 0;
  const { router } = open(
    {
      [ME]: SIGNED_OUT,
      [LOGIN]: () => (++calls === 1 ? limited("4") : json({ email: SHIPPER })),
      "GET /api/quote-requests/7/": () =>
        json({ detail: "No such record." }, 404),
      "GET /api/quote-requests/7/quotes/": () =>
        json({ detail: "No such record." }, 404),
    },
    "/requests/7/quotes",
  );
  await screen.findByRole("heading", { name: "Sign in" });
  fill(SHIPPER, "a-good-password-1");
  press("Sign in");
  await screen.findByText("Too many attempts. Try again in 4 seconds.");
  expect(screen.getByRole("heading", { name: "Sign in" })).toBeTruthy();
  press("Sign in");
  await waitFor(() =>
    expect(router.state.location.pathname).toBe("/requests/7/quotes"),
  );
});
