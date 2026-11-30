import type { BookingValues } from "../booking/types";
import { client } from "./client";
import type { components } from "./schema";

type BookingBody = components["schemas"]["BookingBody"];

export type BookResult =
  | { kind: "ok"; id: number }
  | { kind: "invalid"; body: unknown } // the API answered 400; body is its error object
  | { kind: "conflict"; message: string } // 409: the quote's or request's state blocks it
  | { kind: "failed" }; // anything else: network, 404, 500

// The request body: both contacts trimmed, and the instructions only when there are some.
export function buildBookingBody(values: BookingValues): BookingBody {
  const contact = (c: BookingValues["shipper"]) => ({
    name: c.name.trim(),
    phone: c.phone.trim(),
    email: c.email.trim(),
  });
  const body: BookingBody = {
    shipper_contact: contact(values.shipper),
    receiver_contact: contact(values.receiver),
  };
  const instructions = values.instructions.trim();
  if (instructions) body.special_instructions = instructions;
  return body;
}

// Books the quote. Each call that succeeds makes a booking, so the caller must never call this
// twice for one click.
export async function bookQuote(quoteId: number, values: BookingValues): Promise<BookResult> {
  try {
    const { data, error, response } = await client.POST("/api/quotes/{id}/bookings/", {
      params: { path: { id: quoteId } },
      body: buildBookingBody(values),
    });
    if (data) return { kind: "ok", id: data.id };
    if (response.status === 400) return { kind: "invalid", body: error };
    if (response.status === 409) {
      const detail = (error as { detail?: unknown } | undefined)?.detail;
      return { kind: "conflict", message: typeof detail === "string" ? detail : "" };
    }
    return { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}
