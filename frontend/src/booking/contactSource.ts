import type { ContactValues } from "./types";

// "Book again" (Slice 11) also keeps a pointer to the booking it was pressed on, so the booking
// page can copy that booking's contacts (Slice 12). The pointer is only the booking's id: the
// contacts themselves are never kept in the browser (D-032); the booking page reads them from the
// server, which answers 404 for a booking that is not the shipper's. One pointer per account, in
// its key. It is not part of the quote draft because creating quotes removes the draft and the
// booking page comes after that. Whatever is read back is treated as untrusted (D-030, D-034).

const VERSION = 1;
export const SOURCE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

export const contactSourceKey = (email: string) =>
  `fqc.contactsFrom.v${VERSION}.${email.trim().toLowerCase()}`;

export function saveContactSource(email: string, bookingId: number, now: Date): void {
  try {
    const body = { version: VERSION, savedAt: now.toISOString(), bookingId };
    localStorage.setItem(contactSourceKey(email), JSON.stringify(body));
  } catch {
    // Storage blocked or full: the booking page simply starts blank.
  }
}

export function clearContactSource(email: string): void {
  try {
    localStorage.removeItem(contactSourceKey(email));
  } catch {
    // Nothing to clear if storage cannot be used.
  }
}

// The booking id the pointer names, or null when there is none, it has expired or it is damaged
// (a damaged or expired pointer is removed).
export function loadContactSource(email: string, now: Date): number | null {
  let text: string | null;
  try {
    text = localStorage.getItem(contactSourceKey(email));
  } catch {
    return null;
  }
  if (text === null) return null;
  const id = read(text, now);
  if (id === null) clearContactSource(email);
  return id;
}

function read(text: string, now: Date): number | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return null;
  const { version, savedAt, bookingId } = data as Record<string, unknown>;
  if (version !== VERSION || typeof savedAt !== "string") return null;
  const saved = Date.parse(savedAt);
  if (Number.isNaN(saved) || saved > now.getTime()) return null;
  if (now.getTime() - saved > SOURCE_DAYS * DAY_MS) return null;
  if (typeof bookingId !== "number" || !Number.isSafeInteger(bookingId) || bookingId < 1) return null;
  return bookingId;
}

// A contact read from a booking. The generated type only says "an object", so each field is
// checked to be text before it is put on the screen; anything else is not copied.
export function contactFrom(value: unknown): ContactValues | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const { name, phone, email } = value as Record<string, unknown>;
  if (typeof name !== "string" || typeof phone !== "string" || typeof email !== "string") return null;
  return { name, phone, email };
}
