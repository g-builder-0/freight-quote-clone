// A fake `fetch` for screen tests. Routes are written "METHOD /path/"; every call is recorded
// so a test can count calls and read the body that was sent.
export type Call = {
  method: string;
  path: string;
  search: string; // the query string, "" or like "?page=2"
  body: unknown;
  headers: Headers;
};
export type Handler = (call: Call) => Response | Promise<Response>;

// Unless a test says otherwise, the shipper is signed in (Slice 8): the app asks who is signed in
// before it shows any page.
export const SHIPPER = "shipper@example.com";

export function fakeApi(routes: Record<string, Handler>) {
  // The booking page also asks for the shipper's saved contacts (Slice 15); none, unless a test says.
  routes = {
    "GET /api/auth/me/": () => json({ email: SHIPPER }),
    "GET /api/saved-contacts/": () => json([]),
    ...routes,
  };
  const calls: Call[] = [];
  const fetchFake = async (input: Request): Promise<Response> => {
    const url = new URL(input.url);
    const text = await input.clone().text();
    const call: Call = {
      method: input.method,
      path: url.pathname,
      search: url.search,
      body: text ? JSON.parse(text) : undefined,
      headers: input.headers,
    };
    calls.push(call);
    const handler = routes[`${call.method} ${call.path}`];
    if (!handler) throw new Error(`Unexpected call: ${call.method} ${call.path}`);
    return handler(call);
  };
  return {
    fetch: fetchFake,
    calls,
    count: (route: string) => calls.filter((c) => `${c.method} ${c.path}` === route).length,
    last: (route: string) =>
      [...calls].reverse().find((c) => `${c.method} ${c.path}` === route)?.body as
        | Record<string, unknown>
        | undefined,
  };
}

// Test data: limits that allow the known-good sample request (the API's real limits are not
// repeated here on purpose; messages must come from whatever the limits call returns).
export const limitsBody = {
  unit: {
    weight_lb: { min: 1, max: 4000 },
    length_in: { min: 1, max: 144 },
    width_in: { min: 1, max: 96 },
    height_in: { min: 1, max: 96 },
  },
  text: { special_instructions_max: 500, cancel_reason_max: 500 },
};

// Class preview worked example 1 (docs/slices/slice_05_class_preview.md): 500 lb, 48 x 40 x 48.
export const classPreviewExample = { density: "9.38", suggested_class: "100" };

// Price preview worked example (docs/slices/slice_05_price_preview.md, Case 3).
export const pricePreviewExample = {
  note: "Estimate only. Your final price is set when you request quotes.",
  prices: [
    {
      carrier: { code: "cheap", name: "Cheap and Slow" },
      total: "188.16",
      transit_days: 2,
      line_items: [{ kind: "line_haul", description: "Line haul", amount: "100.00" }],
    },
    {
      carrier: { code: "mid", name: "Mid" },
      total: "221.76",
      transit_days: 1,
      line_items: [],
    },
    {
      carrier: { code: "fast", name: "Fast and Pricey" },
      total: "264.60",
      transit_days: 1,
      line_items: [],
    },
  ],
};

export function json(body: unknown, status = 200) {
  return Response.json(body, { status });
}
