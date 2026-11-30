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
