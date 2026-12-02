import type { Quote } from "../api/useQuotesScreen";

export type Badge = "Lowest price" | "Fastest";

// The cheapest and the fastest bookable quotes get a badge. A quote that cannot be booked never
// gets one and is ignored. If two or more tie, all of them get it; if every bookable quote ties on
// a measure, or only one is bookable, nobody gets it (a badge every card has says nothing).
export function badgesByQuote(quotes: Quote[]): Map<number, Badge[]> {
  const result = new Map<number, Badge[]>();
  const bookable = quotes.filter((quote) => quote.bookable);
  if (bookable.length < 2) return result;
  const award = (badge: Badge, value: (quote: Quote) => number) => {
    const best = Math.min(...bookable.map(value));
    const winners = bookable.filter((quote) => value(quote) === best);
    if (winners.length === bookable.length) return;
    for (const quote of winners) result.set(quote.id, [...(result.get(quote.id) ?? []), badge]);
  };
  award("Lowest price", (quote) => Number(quote.total));
  award("Fastest", (quote) => quote.transit_days);
  return result;
}

// Five dark colors (white text on each is at least 4.5:1). The same name always gets the same one.
export const LOGO_COLORS = ["#1b5faa", "#1f6f5c", "#8a3b12", "#5b3a8c", "#a02c4c"];

export function logoColor(name: string): string {
  let sum = 0;
  for (const letter of name) sum += letter.codePointAt(0) ?? 0;
  return LOGO_COLORS[sum % LOGO_COLORS.length];
}

// "Mid" -> "M", "Fast and pricey" -> "FP" (first letters of the first two words that are not
// "and"/"of"/"the"), "" -> "".
export function initials(name: string): string {
  const words = name
    .split(/\s+/)
    .filter((word) => word && !["and", "of", "the"].includes(word.toLowerCase()));
  return words
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("");
}
