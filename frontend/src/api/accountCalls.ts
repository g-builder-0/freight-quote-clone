import { client } from "./client";
import { retryAfterSeconds } from "./createQuotes";

export type Read = { kind: "signedIn"; email: string } | { kind: "signedOut" } | { kind: "failed" };

// Asks who is signed in. Also makes Django set the CSRF cookie that later requests repeat.
export async function readAccount(): Promise<Read> {
  try {
    const { data, response } = await client.GET("/api/auth/me/");
    if (data) return { kind: "signedIn", email: data.email };
    return response.status === 401 ? { kind: "signedOut" } : { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}

export type SignInResult =
  | { kind: "ok"; email: string }
  | { kind: "invalid"; body: unknown } // the API answered 400; body is its error object
  | { kind: "throttled"; seconds: number | null } // 429: too many attempts (Retry-After, if readable)
  | { kind: "failed" }; // anything else: network, 500

// The API documents the 400 body loosely, so `error` is passed on as an unknown value.
async function send(
  path: "/api/auth/login/" | "/api/auth/register/",
  email: string,
  password: string,
): Promise<SignInResult> {
  try {
    const { data, error, response } = await client.POST(path, { body: { email, password } });
    if (response.ok && data) return { kind: "ok", email: (data as { email: string }).email };
    if (response.status === 400) {
      return { kind: "invalid", body: error as unknown };
    }
    if (response.status === 429) return { kind: "throttled", seconds: retryAfterSeconds(response) };
    return { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}

export const signInCall = (email: string, password: string) =>
  send("/api/auth/login/", email, password);
export const createAccountCall = (email: string, password: string) =>
  send("/api/auth/register/", email, password);

// Ends the session. True when the API said so.
export async function signOutCall(): Promise<boolean> {
  try {
    const { response } = await client.POST("/api/auth/logout/");
    return response.ok;
  } catch {
    return false;
  }
}
