// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { client } from "./client";
import { fakeApi, json } from "../test/fakeApi";

afterEach(() => {
  vi.unstubAllGlobals();
  document.cookie = "csrftoken=; expires=Thu, 01 Jan 1970 00:00:00 GMT";
});

// Slice 8, case 20: the CSRF token from the cookie rides on every request that changes something.
test("a request that changes data carries the CSRF token from the cookie", async () => {
  document.cookie = "csrftoken=abc123";
  const api = fakeApi({
    "POST /api/auth/logout/": () => new Response(null, { status: 204 }),
    "POST /api/class-preview/": () => json({ density: "1", suggested_class: "500" }),
  });
  vi.stubGlobal("fetch", vi.fn(api.fetch));
  await client.POST("/api/auth/logout/");
  await client.POST("/api/class-preview/", {
    body: { weight_lb: 1, length_in: 1, width_in: 1, height_in: 1 },
  });
  for (const call of api.calls) expect(call.headers.get("X-CSRFToken")).toBe("abc123");
});

test("a read does not carry the token", async () => {
  document.cookie = "csrftoken=abc123";
  const api = fakeApi({ "GET /api/limits/": () => json({}) });
  vi.stubGlobal("fetch", vi.fn(api.fetch));
  await client.GET("/api/limits/");
  expect(api.calls[0].headers.has("X-CSRFToken")).toBe(false);
});

test("with no cookie no token is sent and nothing breaks", async () => {
  const api = fakeApi({ "POST /api/auth/logout/": () => new Response(null, { status: 204 }) });
  vi.stubGlobal("fetch", vi.fn(api.fetch));
  const { response } = await client.POST("/api/auth/logout/");
  expect(response.status).toBe(204);
  expect(api.calls[0].headers.has("X-CSRFToken")).toBe(false);
});

test("the token is read fresh on each request, because signing in changes it", async () => {
  const api = fakeApi({ "POST /api/auth/logout/": () => new Response(null, { status: 204 }) });
  vi.stubGlobal("fetch", vi.fn(api.fetch));
  document.cookie = "csrftoken=first";
  await client.POST("/api/auth/logout/");
  document.cookie = "csrftoken=second";
  await client.POST("/api/auth/logout/");
  expect(api.calls.map((call) => call.headers.get("X-CSRFToken"))).toEqual(["first", "second"]);
});

test("a token with other cookies around it is found", async () => {
  document.cookie = "other=1";
  document.cookie = "csrftoken=mine";
  document.cookie = "another=2";
  const api = fakeApi({ "POST /api/auth/logout/": () => new Response(null, { status: 204 }) });
  vi.stubGlobal("fetch", vi.fn(api.fetch));
  await client.POST("/api/auth/logout/");
  expect(api.calls[0].headers.get("X-CSRFToken")).toBe("mine");
});

test("a 401 from a record tells the app the shipper is signed out; one from the sign-in calls does not", async () => {
  const api = fakeApi({
    "GET /api/limits/": () => json({ detail: "Sign in to continue." }, 401),
    "POST /api/auth/login/": () => json({ detail: "x" }, 401),
  });
  vi.stubGlobal("fetch", vi.fn(api.fetch));
  const { onSignedOut } = await import("./client");
  const heard = vi.fn();
  const stop = onSignedOut(heard);
  await client.POST("/api/auth/login/", { body: { email: "a@b.co", password: "x" } });
  expect(heard).not.toHaveBeenCalled();
  await client.GET("/api/limits/");
  expect(heard).toHaveBeenCalledTimes(1);
  stop();
  await client.GET("/api/limits/");
  expect(heard).toHaveBeenCalledTimes(1);
});
