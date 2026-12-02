export const STEPS = ["Shipment", "Items", "Quotes", "Book", "Confirmed"] as const;

// Which step a page belongs to, or null for a page that has none (the print pages and anything
// unknown).
export function stepIndex(pathname: string): number | null {
  if (pathname === "/") return 0;
  if (pathname === "/items") return 1;
  if (/^\/requests\/\d+\/quotes$/.test(pathname)) return 2;
  if (/^\/quotes\/\d+\/book$/.test(pathname)) return 3;
  if (/^\/bookings\/\d+$/.test(pathname)) return 4;
  return null;
}
