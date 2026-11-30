import { client } from "./client";
import type { Booking } from "./bookingReads";

export type CancelResult =
  | { kind: "ok"; booking: Booking }
  | { kind: "invalid"; body: unknown } // the API answered 400; body is its error object
  | { kind: "conflict"; message: string } // 409: the booking is not in a state that can be cancelled
  | { kind: "failed" }; // anything else: network, 404, 500

// Cancels the booking. Each call that succeeds changes the booking, so the caller must never
// call this twice for one click.
export async function cancelBooking(id: number, reason: string): Promise<CancelResult> {
  try {
    const { data, error, response } = await client.POST("/api/bookings/{id}/cancel/", {
      params: { path: { id } },
      body: { reason },
    });
    if (data) return { kind: "ok", booking: data };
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

function firstText(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (Array.isArray(value) && typeof value[0] === "string") return value[0];
  return null;
}

// The body of a 400: the API's message for the reason, and any other message with no field.
export function mapCancelErrors(body: unknown): { reason: string | null; general: string | null } {
  const out = { reason: null as string | null, general: null as string | null };
  if (!body || typeof body !== "object") return out;
  for (const [key, value] of Object.entries(body as Record<string, unknown>)) {
    const text = firstText(value);
    if (!text) continue;
    if (key === "reason") out.reason = text;
    else out.general = text;
  }
  return out;
}
