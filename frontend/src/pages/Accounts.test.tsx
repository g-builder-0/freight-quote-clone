// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, expect, test, vi } from "vitest";
import App from "../App";
import { fakeApi, json, limitsBody, SHIPPER, type Handler } from "../test/fakeApi";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.cookie = "csrftoken=; expires=Thu, 01 Jan 1970 00:00:00 GMT";
});

const ME = "GET /api/auth/me/";
const LOGIN = "POST /api/auth/login/";
const REGISTER = "POST /api/auth/register/";
const LOGOUT = "POST /api/auth/logout/";
const SIGNED_OUT = () => json({ detail: "Sign in to continue." }, 401);
const NOT_FOUND = () => json({ detail: "No such record." }, 404);

function open(routes: Record<string, Handler>, entry: string) {
  const api = fakeApi(routes);
  vi.stubGlobal("fetch", vi.fn(api.fetch));
  const router = createMemoryRouter([{ path: "*", element: <App /> }], { initialEntries: [entry] });
  const view = render(<RouterProvider router={router} />);
  return { api, router, view };
}

function signInWith(email: string, password: string) {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: email } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: password } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
}

// Slice 8, case 15
test("signed out, any page sends the shipper to the sign-in screen", async () => {
  for (const entry of ["/", "/items", "/requests/7/quotes", "/quotes/3/book", "/bookings/5"]) {
    const { router } = open({ [ME]: SIGNED_OUT }, entry);
    await screen.findByRole("heading", { name: "Sign in" });
    expect(router.state.location.pathname).toBe("/sign-in");
    cleanup();
  }
});

test("the two print pages also send a signed-out shipper to the sign-in screen", async () => {
  for (const entry of ["/bookings/5/bill-of-lading", "/bookings/5/labels"]) {
    const { router } = open({ [ME]: SIGNED_OUT }, entry);
    await screen.findByRole("heading", { name: "Sign in" });
    expect(router.state.location.pathname).toBe("/sign-in");
    cleanup();
  }
});

test("after signing in the shipper lands on the page they asked for", async () => {
  const { router } = open(
    {
      [ME]: SIGNED_OUT,
      [LOGIN]: () => json({ email: SHIPPER }),
      "GET /api/quote-requests/7/": NOT_FOUND,
      "GET /api/quote-requests/7/quotes/": NOT_FOUND,
    },
    "/requests/7/quotes",
  );
  await screen.findByRole("heading", { name: "Sign in" });
  signInWith(SHIPPER, "a-good-password-1");
  await waitFor(() => expect(router.state.location.pathname).toBe("/requests/7/quotes"));
  expect(screen.queryByRole("heading", { name: "Sign in" })).toBeNull();
});

test("signing in from the start lands on the first page", async () => {
  const { router } = open(
    {
      [ME]: SIGNED_OUT,
      [LOGIN]: () => json({ email: SHIPPER }),
      "GET /api/limits/": () => json({}),
    },
    "/sign-in",
  );
  await screen.findByRole("heading", { name: "Sign in" });
  signInWith(SHIPPER, "a-good-password-1");
  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
});

test("a shipper who is already signed in is sent past the sign-in screen", async () => {
  const { router } = open({ "GET /api/limits/": () => json({}) }, "/sign-in");
  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
});

// Case 16
test("the sign-in form sends the typed values and shows the API's message", async () => {
  const wrong = "The email or password is not right.";
  const { api } = open(
    { [ME]: SIGNED_OUT, [LOGIN]: () => json({ detail: wrong }, 400) },
    "/sign-in",
  );
  await screen.findByRole("heading", { name: "Sign in" });
  signInWith("anne@example.com", "wrong-password-1");
  expect((await screen.findByRole("alert")).textContent).toBe(wrong);
  expect(api.last(LOGIN)).toEqual({ email: "anne@example.com", password: "wrong-password-1" });
  expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("anne@example.com");
});

test("an empty sign-in form is not sent and says what is missing", async () => {
  const { api } = open({ [ME]: SIGNED_OUT }, "/sign-in");
  await screen.findByRole("heading", { name: "Sign in" });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  expect(await screen.findByText("Enter your email address.")).toBeTruthy();
  expect(screen.getByText("Enter your password.")).toBeTruthy();
  expect(api.count(LOGIN)).toBe(0);
});

test("a sign-in that cannot be reached says so in plain words", async () => {
  open({ [ME]: SIGNED_OUT, [LOGIN]: () => json({}, 500) }, "/sign-in");
  await screen.findByRole("heading", { name: "Sign in" });
  signInWith("anne@example.com", "a-good-password-1");
  expect((await screen.findByRole("alert")).textContent).toBe("Something went wrong. Try again.");
});

test("the create-account form shows each field's message next to the field", async () => {
  const { api } = open(
    {
      [ME]: SIGNED_OUT,
      [REGISTER]: () =>
        json(
          {
            email: ["An account with this email already exists."],
            password: ["This password is too common."],
          },
          400,
        ),
    },
    "/create-account",
  );
  await screen.findByRole("heading", { name: "Create an account" });
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "anne@example.com" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "password" } });
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
  const email = await screen.findByText("An account with this email already exists.");
  expect(email.id).toBe(screen.getByLabelText("Email").getAttribute("aria-describedby"));
  const password = screen.getByText("This password is too common.");
  expect(password.id).toBe(screen.getByLabelText("Password").getAttribute("aria-describedby"));
  expect(api.last(REGISTER)).toEqual({ email: "anne@example.com", password: "password" });
});

test("creating an account signs the shipper in and goes to the first page", async () => {
  const { router } = open(
    {
      [ME]: SIGNED_OUT,
      [REGISTER]: () => json({ email: "new@example.com" }, 201),
      "GET /api/limits/": () => json({}),
    },
    "/create-account",
  );
  await screen.findByRole("heading", { name: "Create an account" });
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "new@example.com" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "a-good-password-1" } });
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  expect(await screen.findByText("new@example.com")).toBeTruthy();
});

test("each sign-in screen links to the other", async () => {
  const { router } = open({ [ME]: SIGNED_OUT }, "/sign-in");
  fireEvent.click(await screen.findByRole("link", { name: "Create an account" }));
  await screen.findByRole("heading", { name: "Create an account" });
  expect(router.state.location.pathname).toBe("/create-account");
  fireEvent.click(screen.getByRole("link", { name: "Sign in" }));
  await screen.findByRole("heading", { name: "Sign in" });
  expect(router.state.location.pathname).toBe("/sign-in");
});

// Case 17
test("the header shows who is signed in with a Sign out button, and signing out leaves", async () => {
  const { router, api } = open(
    { "GET /api/limits/": () => json({}), [LOGOUT]: () => new Response(null, { status: 204 }) },
    "/",
  );
  const header = (await screen.findByText(SHIPPER)).closest("header") as HTMLElement;
  expect(header.textContent).toContain("Freight Quote Clone");
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  await screen.findByRole("heading", { name: "Sign in" });
  expect(router.state.location.pathname).toBe("/sign-in");
  expect(api.count(LOGOUT)).toBe(1);
  expect(screen.queryByText(SHIPPER)).toBeNull();
});

test("the header shows nobody while signed out", async () => {
  open({ [ME]: SIGNED_OUT }, "/sign-in");
  await screen.findByRole("heading", { name: "Sign in" });
  expect(screen.queryByRole("button", { name: "Sign out" })).toBeNull();
});

// Case 18
test("a 401 in the middle of a session sends the shipper to the sign-in screen", async () => {
  const { router } = open(
    {
      "GET /api/limits/": () => json(limitsBody),
      "GET /api/quote-requests/7/": SIGNED_OUT,
      "GET /api/quote-requests/7/quotes/": SIGNED_OUT,
    },
    "/requests/7/quotes",
  );
  await screen.findByRole("heading", { name: "Sign in" });
  expect(router.state.location.pathname).toBe("/sign-in");
  expect(screen.queryByText(SHIPPER)).toBeNull();
});

// Case 19
test("the step bar is not shown on the sign-in and create-account screens", async () => {
  for (const entry of ["/sign-in", "/create-account"]) {
    open({ [ME]: SIGNED_OUT }, entry);
    await screen.findByRole("button", { name: /Sign in|Create account/ });
    expect(screen.queryByRole("navigation", { name: "Progress" })).toBeNull();
    cleanup();
  }
});

test("while the app asks who is signed in it shows a loading placeholder, not the sign-in screen", async () => {
  let release: (response: Response) => void = () => {};
  open({ [ME]: () => new Promise<Response>((resolve) => (release = resolve)) }, "/");
  expect((await screen.findByRole("status")).textContent).toBe("Checking your sign-in…");
  expect(screen.queryByRole("heading", { name: "Sign in" })).toBeNull();
  release(json({ email: SHIPPER }));
});

test("if the sign-in check itself fails the shipper can try again", async () => {
  let fail = true;
  const { api } = open(
    {
      [ME]: () => (fail ? json({}, 500) : json({ email: SHIPPER })),
      "GET /api/limits/": () => json({}),
    },
    "/",
  );
  expect((await screen.findByText("We could not check your sign-in. Try again.")).textContent).toBeTruthy();
  fail = false;
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByText(SHIPPER);
  expect(api.count(ME)).toBe(2);
});
