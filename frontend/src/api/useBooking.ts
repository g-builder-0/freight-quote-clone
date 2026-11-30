import { useEffect, useState } from "react";
import { client } from "./client";

export type BookingState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; bookingNumber: string };

// Reads one booking (for the confirmation stand-in; the real confirmation screen replaces it).
export function useBooking(id: number | null): BookingState {
  const [done, setDone] = useState<{ id: number; result: BookingState } | null>(null);

  useEffect(() => {
    if (id === null) return;
    let cancelled = false;
    client
      .GET("/api/bookings/{id}/", { params: { path: { id } } })
      .then(({ data }) => {
        if (cancelled) return;
        setDone({
          id,
          result: data
            ? { status: "ready", bookingNumber: data.booking_number }
            : { status: "error" },
        });
      })
      .catch(() => {
        if (!cancelled) setDone({ id, result: { status: "error" } });
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (id === null) return { status: "error" };
  if (done === null || done.id !== id) return { status: "loading" };
  return done.result;
}
