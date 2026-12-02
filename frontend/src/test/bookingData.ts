// Test data for the booking confirmation, bill of lading and labels (screen 4). The values come
// from the Slice 3 worked examples (docs/slices/slice_03_booking.md): Case 1 for the booking and
// its bill of lading, Case 3 for the seven labels. Made-up values are marked as such.
import { DANA, MARCUS, quote } from "./quoteData";

export const CASE1_INSTRUCTIONS =
  "Carrier must provide a liftgate for delivery; the delivery address is a residence with no loading dock. Call receiver 30 minutes before delivery.";

// Case 1: Example 1 mid-carrier quote, $913.85, pickup Monday 2026-11-30, delivery Thursday
// 2026-12-03, booked Wednesday 2026-11-25 at 09:30 America/Chicago (15:30 UTC).
export const BOOKING = {
  id: 1,
  booking_number: "BK-000001",
  status: "booked",
  quote: 32,
  carrier: { code: "mid", name: "Mid" },
  confirmation_total: "913.85",
  booked_at: "2026-11-25T15:30:00Z",
  shipper_contact: DANA,
  receiver_contact: MARCUS,
  special_instructions: CASE1_INSTRUCTIONS,
  cancelled_at: null,
  cancel_reason: "",
  events: [],
};

// Cancelled at 10:00 with the reason of Case 4g.
export const CANCELLED_BOOKING = {
  ...BOOKING,
  status: "cancelled",
  cancelled_at: "2026-11-25T16:00:00Z",
  cancel_reason: "Shipper cancelled",
};

export const CASE1_QUOTE = quote({
  id: 32,
  carrier: { code: "mid", name: "Mid" },
  total: "913.85",
  transit_days: 3,
  estimated_delivery_date: "2026-12-03",
});

// Case 1 bill of lading. The street of the consignee and the unit sizes are made up (the case
// does not give sizes); everything else is as the case states.
export const BILL_OF_LADING = {
  number: "BK-000001",
  booking_date: "2026-11-25",
  pickup_date: "2026-11-30",
  carrier: { code: "mid", name: "Mid" },
  shipper: {
    ...DANA,
    street: "2200 Commerce Park Way",
    city: "Allen",
    state: "TX",
    postal_code: "75002",
    location_type: "business_dock",
  },
  consignee: {
    ...MARCUS,
    street: "418 Magnolia Ridge Dr SE",
    city: "Atlanta",
    state: "GA",
    postal_code: "30301",
    location_type: "residential",
  },
  units: [
    {
      unit_type: "pallet",
      quantity: 1,
      weight_lb: 1200,
      length_in: 48,
      width_in: 40,
      height_in: 48,
      freight_class: "55",
      commodity_description: "Ceramic floor tiles, boxed",
      nmfc_code: "",
      stackable: false,
    },
    {
      unit_type: "crate",
      quantity: 1,
      weight_lb: 400,
      length_in: 36,
      width_in: 24,
      height_in: 24,
      freight_class: "125",
      commodity_description: "Rack-mount network switches",
      nmfc_code: "",
      stackable: true,
    },
  ],
  total_weight_lb: 1600,
  accessorials: ["liftgate"],
  special_instructions: CASE1_INSTRUCTIONS,
};

// Case 3: seven labels (3 pallets of 400 lb, 2 crates of 250 lb, 2 drums of 150 lb).
const LABEL_UNITS: [string, number, string, string][] = [
  ["pallet", 400, "70", "Packaged hardware fasteners"],
  ["pallet", 400, "70", "Packaged hardware fasteners"],
  ["pallet", 400, "70", "Packaged hardware fasteners"],
  ["crate", 250, "70", "Replacement electric motor housings"],
  ["crate", 250, "70", "Replacement electric motor housings"],
  ["drum", 150, "150", "Food-grade vegetable oil, sealed drums"],
  ["drum", 150, "150", "Food-grade vegetable oil, sealed drums"],
];

export const LABELS = LABEL_UNITS.map(([unit_type, weight_lb, freight_class, description], i) => ({
  booking_number: "BK-000001",
  unit_number: i + 1,
  total_units: 7,
  barcode: `BK-000001-${String(i + 1).padStart(2, "0")}-07`,
  unit_type,
  weight_lb,
  freight_class,
  commodity_description: description,
  shipper_name: "Dana Whitfield",
  shipper_city: "Allen",
  shipper_state: "TX",
  consignee_name: "Elena Ortiz",
  consignee_city: "Los Angeles",
  consignee_state: "CA",
  destination_postal_code: "90001",
  carrier_name: "Cheap and Slow",
  pickup_date: "2026-12-07",
}));

// Slice 4: a booking that has been picked up (Mon 2026-11-30 08:00 Chicago, Dallas) and is in
// transit (15:30 Chicago, Memphis, with a note). Values are made up; the statuses and the order
// are from the Slice 4 spec.
export const PICKED_UP_EVENT = {
  status: "picked_up",
  occurred_at: "2026-11-30T14:00:00Z",
  location: "Dallas, TX",
  note: "",
};
export const IN_TRANSIT_EVENT = {
  status: "in_transit",
  occurred_at: "2026-11-30T21:30:00Z",
  location: "Memphis, TN",
  note: "Departed terminal",
};
export const DELIVERED_EVENT = {
  status: "delivered",
  occurred_at: "2026-12-03T17:15:00Z",
  location: "Atlanta, GA",
  note: "Signed M. Bell",
};
export const PICKED_UP_BOOKING = { ...BOOKING, status: "picked_up", events: [PICKED_UP_EVENT] };
export const IN_TRANSIT_BOOKING = {
  ...BOOKING,
  status: "in_transit",
  events: [PICKED_UP_EVENT, IN_TRANSIT_EVENT],
};
export const DELIVERED_BOOKING = {
  ...BOOKING,
  status: "delivered",
  events: [PICKED_UP_EVENT, IN_TRANSIT_EVENT, DELIVERED_EVENT],
};
