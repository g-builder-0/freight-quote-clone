import createClient from "openapi-fetch";
import type { paths } from "./schema";

// The only file in the project that imports the request library. Everything
// else calls `client`, so a later switch to another way of sending requests
// changes this file alone.
export const client = createClient<paths>({
  // The page's own address. In development Vite forwards /api to Django, so the
  // browser only ever talks to one origin. (Tests run without a browser, where
  // there is no page address; an empty string is used there.)
  baseUrl: globalThis.location?.origin ?? "",
  // Look `fetch` up on every call rather than once at start-up, so tests can
  // replace it.
  fetch: (request) => globalThis.fetch(request),
});

// Sign-in is a session cookie (Slice 8). Django asks every request that changes something to
// repeat the CSRF token it put in the `csrftoken` cookie, in this header. The cookie is read on
// each request, because signing in gives a new token.
const READS = new Set(["GET", "HEAD", "OPTIONS"]);

function csrfToken(): string | null {
  const found = globalThis.document?.cookie.match(/(?:^|;\s*)csrftoken=([^;]*)/);
  return found ? decodeURIComponent(found[1]) : null;
}

// One listener at a time: the account provider asks to hear when the API says "sign in".
let signedOutListener: (() => void) | null = null;

export function onSignedOut(listener: () => void): () => void {
  signedOutListener = listener;
  return () => {
    if (signedOutListener === listener) signedOutListener = null;
  };
}

client.use({
  onRequest({ request }) {
    if (!READS.has(request.method)) {
      const token = csrfToken();
      if (token) request.headers.set("X-CSRFToken", token);
    }
    return request;
  },
  onResponse({ request, response }) {
    // A 401 from a record means the session has ended. The sign-in calls answer for themselves.
    if (response.status === 401 && !new URL(request.url).pathname.startsWith("/api/auth/")) {
      signedOutListener?.();
    }
    return response;
  },
});
