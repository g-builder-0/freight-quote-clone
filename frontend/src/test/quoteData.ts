// Test data for the quotes screen. Where a number comes from a worked example the source is
// named; made-up values are marked as such.

// Price preview worked example, Case 3 (docs/slices/slice_05_price_preview.md): one pallet,
// 48 x 40 x 40 in, 200 lb, class 175, business dock to business dock (75002 to 75201).
// Totals 188.16, 221.76 and 264.60 with transit days 2, 1 and 1; line-haul class 175 147.00,
// 168.00 and 196.00; fuel 41.16, 53.76 and 68.60. The street addresses are made up.
export const DISPLAY_REQUEST = {
  id: 7,
  origin_street: "100 Main St",
  origin_city: "Allen",
  origin_state: "TX",
  origin_postal_code: "75002",
  origin_location_type: "business_dock",
  destination_street: "200 Oak Ave",
  destination_city: "Dallas",
  destination_state: "TX",
  destination_postal_code: "75201",
  destination_location_type: "business_dock",
  pickup_date: "2026-11-16", // a Monday
  liftgate_requested: false,
  appointment_requested: false,
  created_at: "2026-11-12T20:00:00Z",
  handling_units: [
    {
      id: 11,
      unit_type: "pallet",
      quantity: 1,
      length_in: 48,
      width_in: 40,
      height_in: 40,
      weight_lb: 200,
      stackable: false,
      commodity_description: "Boxed widgets",
      freight_class: "",
      density: "4.50",
      suggested_class: "175",
    },
  ],
};

// The known-good sample of quotes/tests/test_api.py as a saved request (density 9.60, class 100).
export const SAMPLE_SAVED_REQUEST = {
  id: 7,
  origin_street: "100 Main St",
  origin_city: "Allen",
  origin_state: "TX",
  origin_postal_code: "75002",
  origin_location_type: "business_dock",
  destination_street: "200 Oak Ave",
  destination_city: "Chicago",
  destination_state: "IL",
  destination_postal_code: "60601-1234",
  destination_location_type: "residential",
  pickup_date: "2026-11-16",
  liftgate_requested: false,
  appointment_requested: false,
  created_at: "2026-11-12T20:00:00Z",
  handling_units: [
    {
      id: 21,
      unit_type: "pallet",
      quantity: 1,
      length_in: 60,
      width_in: 40,
      height_in: 30,
      weight_lb: 400,
      stackable: true,
      commodity_description: "Boxed widgets",
      freight_class: "",
      nmfc_code: "",
      density: "9.60",
      suggested_class: "100",
    },
  ],
};

// The fixed "now" of the tests: Thursday 12 November 2026, 2:00 PM in Chicago (20:00 UTC).
export const NOW = "2026-11-12T20:00:00Z";

type Line = { kind: string; description: string; source: string; reason: string; amount: string };

const line = (kind: string, description: string, amount: string, source = "", reason = ""): Line => ({
  kind,
  description,
  source,
  reason,
  amount,
});

export function quote(over: Record<string, unknown> & { carrier: { code: string; name: string } }) {
  return {
    id: 1,
    quote_request: 7,
    total: "0.00",
    line_items: [] as Line[],
    transit_days: 1,
    estimated_delivery_date: "2026-11-17",
    created_at: "2026-11-12T20:41:00Z",
    expires_at: "2026-11-19T20:41:00Z", // 2:41 PM in Chicago (CST)
    class_table_version: "test",
    rate_table_version: "test",
    unit_classes: [{ handling_unit: 11, freight_class: "175" }],
    bookable: true,
    not_bookable_reason: "",
    ...over,
  };
}

// The newest set, in the API's carrier order (cheap, mid, fast).
export const NEWEST_SET = [
  quote({
    id: 31,
    carrier: { code: "cheap", name: "Cheap and Slow" },
    total: "188.16",
    transit_days: 2,
    estimated_delivery_date: "2026-11-18", // Monday 16th + 2 business days
    line_items: [
      line("line_haul", "Line-haul, class 175", "147.00"),
      line("fuel", "Fuel (28%)", "41.16"),
    ],
  }),
  quote({
    id: 32,
    carrier: { code: "mid", name: "Mid" },
    total: "221.76",
    transit_days: 1,
    estimated_delivery_date: "2026-11-17",
    line_items: [
      line("line_haul", "Line-haul, class 175", "168.00"),
      line("fuel", "Fuel (32%)", "53.76"),
    ],
  }),
  quote({
    id: 33,
    carrier: { code: "fast", name: "Fast and Pricey" },
    total: "264.60",
    transit_days: 1,
    estimated_delivery_date: "2026-11-17",
    line_items: [
      line("line_haul", "Line-haul, class 175", "196.00"),
      line("fuel", "Fuel (35%)", "68.60"),
    ],
  }),
];

// An older set, made up for the test (the prices are deliberately unlike the newest set's).
export const OLDER_SET = [
  quote({
    id: 21,
    carrier: { code: "cheap", name: "Cheap and Slow" },
    total: "999.01",
    created_at: "2026-11-11T15:00:00Z",
    expires_at: "2026-11-18T15:00:00Z",
  }),
  quote({
    id: 22,
    carrier: { code: "mid", name: "Mid" },
    total: "999.02",
    created_at: "2026-11-11T15:00:00Z",
    expires_at: "2026-11-18T15:00:00Z",
  }),
];

// Price preview Case 1, Mid carrier: line-haul class 55 314.16, class 125 238.00, fuel (32%)
// 176.69, residential delivery 100.00, liftgate 85.00; total 913.85.
export const MID_WITH_FEES = quote({
  id: 32,
  carrier: { code: "mid", name: "Mid" },
  total: "913.85",
  transit_days: 3,
  estimated_delivery_date: "2026-11-19",
  line_items: [
    line("line_haul", "Line-haul, class 55", "314.16"),
    line("line_haul", "Line-haul, class 125", "238.00"),
    line("fuel", "Fuel (32%)", "176.69"),
    line("accessorial", "Residential delivery", "100.00", "auto", "residential delivery address"),
    line("accessorial", "Liftgate", "85.00", "requested"),
  ],
});

// The Mid quote of NEWEST_SET as the single-quote endpoint returns it (same fields).
export const MID_QUOTE = NEWEST_SET[1];

// Contacts of the Slice 3 worked examples (docs/slices/slice_05_contacts_change.md).
export const DANA = { name: "Dana Whitfield", phone: "972-555-0142", email: "dana.whitfield@example.com" };
export const MARCUS = { name: "Marcus Bell", phone: "404-555-0178", email: "marcus.bell@example.com" };
