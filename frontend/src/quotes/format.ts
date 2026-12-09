import type { Quote, SavedRequest } from "../api/useQuotesScreen";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// "2026-11-17" -> "Tue Nov 17". A date without a time has no time zone, so it is read as is.
export function dayLabel(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return `${DAYS[weekday]} ${MONTHS[month - 1]} ${day}`;
}

// Whole calendar days from `now`'s date to `when`'s date on the shipper's own clock. Built from
// the date parts, not from milliseconds between the two, so a 23- or 25-hour day (a clock change)
// cannot shift the count.
function calendarDaysUntil(when: Date, now: Date): number {
  const from = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const to = Date.UTC(when.getFullYear(), when.getMonth(), when.getDate());
  return Math.round((to - from) / 86_400_000);
}

// An instant shown on the shipper's own clock: "Nov 19".
function localDate(when: Date): string {
  return `${MONTHS[when.getMonth()]} ${when.getDate()}`;
}

// "Expires today", "Expires tomorrow", "Expires in 3 days" (Slice 20, D-097); the exact date and
// time are in the details pop-up (`expiryLong`).
export function expiryShort(expiresAt: string, now: Date): string {
  const when = new Date(expiresAt);
  const left = calendarDaysUntil(when, now);
  if (left < 0) return `Expired ${localDate(when)}`;
  if (left === 0) return "Expires today";
  if (left === 1) return "Expires tomorrow";
  return `Expires in ${left} days`;
}

// "Expires Nov 19, 2:41 PM CST"
export function expiryLong(expiresAt: string): string {
  const when = new Date(expiresAt);
  const time = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(when);
  return `Expires ${localDate(when)}, ${time}`;
}

export const money = (amount: string) => `$${amount}`;

export const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

export function carrierName(quote: Quote): string {
  const name = quote.carrier.name;
  return typeof name === "string" ? name : "";
}

// Quotes grouped by estimated delivery date, earliest first; the API's order within a date.
export function groupByDelivery(quotes: Quote[]): { date: string; quotes: Quote[] }[] {
  const groups = new Map<string, Quote[]>();
  for (const quote of quotes) {
    groups.set(quote.estimated_delivery_date, [
      ...(groups.get(quote.estimated_delivery_date) ?? []),
      quote,
    ]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([date, list]) => ({ date, quotes: list }));
}

const UNIT_WORDS: Record<string, string> = {
  pallet: "pallet",
  crate: "crate",
  drum: "drum",
  carton: "carton",
};

// "2 pallets, 1 crate, 400 lb": counts by type (first appearance first); the weight is each
// unit's weight times its quantity (the API stores the weight of one unit).
// One line of freight, as the quotes page and My shipments both write it (Slice 21, D-103).
// `weight_lb` is the weight of one unit.
export type ItemLine = { unit_type: string; quantity: number; weight_lb: number };

export function itemsSummary(items: readonly ItemLine[]): string {
  const counts = new Map<string, number>();
  let weight = 0;
  for (const unit of items) {
    counts.set(unit.unit_type, (counts.get(unit.unit_type) ?? 0) + unit.quantity);
    weight += unit.quantity * unit.weight_lb;
  }
  const parts = [...counts.entries()].map(
    ([type, n]) => `${n} ${UNIT_WORDS[type] ?? type}${n === 1 ? "" : "s"}`,
  );
  return `${parts.join(", ")}, ${weight} lb`;
}

export function routeSummary(request: SavedRequest): string {
  const from = `${request.origin_city}, ${request.origin_state} ${request.origin_postal_code}`;
  const to = `${request.destination_city}, ${request.destination_state} ${request.destination_postal_code}`;
  return `${from} to ${to}`;
}
