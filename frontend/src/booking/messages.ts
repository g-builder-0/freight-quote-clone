import type { BookingProblems } from "./validate";

function firstText(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (Array.isArray(value) && typeof value[0] === "string") return value[0];
  return null;
}

export type MappedBookingErrors = {
  problems: BookingProblems;
  general: string | null; // a problem with no field to put it beside
};

const SIDES: Record<string, "shipper" | "receiver"> = {
  shipper_contact: "shipper",
  receiver_contact: "receiver",
};
const FIELDS = ["name", "phone", "email"];

// Turns the body of a 400 into problems keyed like the screen's own checks. The API's messages
// are shown as written.
export function mapBookingErrors(body: unknown): MappedBookingErrors {
  const out: MappedBookingErrors = { problems: {}, general: null };
  if (!body || typeof body !== "object") return out;
  for (const [key, value] of Object.entries(body as Record<string, unknown>)) {
    const side = SIDES[key];
    if (side && value && typeof value === "object" && !Array.isArray(value)) {
      for (const [field, fieldValue] of Object.entries(value as Record<string, unknown>)) {
        const text = firstText(fieldValue);
        if (!text) continue;
        if (FIELDS.includes(field)) out.problems[`${side}.${field}`] = text;
        else out.general = text;
      }
    } else if (key === "special_instructions") {
      const text = firstText(value);
      if (text) out.problems.instructions = text;
    } else {
      const text = firstText(value);
      if (text) out.general = text;
    }
  }
  return out;
}

// Shown above the contact fields of a repeat booking (Slice 12).
export const contactsCopied = (bookingNumber: string) =>
  `Contacts copied from ${bookingNumber}. Check them before you book.`;
export const contactsNotCopied =
  "We could not copy the contacts from your earlier shipment. Enter them below.";
export const clearContactsLabel = "Clear contacts";
