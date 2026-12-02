import type { Booking } from "../api/bookingReads";
import { eventTime, statusLabel } from "./format";
import { confirmationMessages } from "./messages";

// The four steps of a journey, in order. "booked" is not a tracking event: its time is the
// booking's own booked_at.
const STEPS = ["booked", "picked_up", "in_transit", "delivered"] as const;

// Shows how far a booking has got. A step that has been reached shows when it happened (and
// where, and any note); a step not yet reached is dimmed and says so. The latest step reached is
// marked as the current one for screen readers.
export default function StatusTimeline({ booking }: { booking: Booking }) {
  const reached = new Map<string, { when: string; location: string; note: string }>();
  reached.set("booked", { when: booking.booked_at, location: "", note: "" });
  for (const event of booking.events) {
    reached.set(event.status, {
      when: event.occurred_at,
      location: event.location,
      note: event.note,
    });
  }
  const current = [...STEPS].reverse().find((step) => reached.has(step));
  return (
    <ol className="timeline" aria-label="Shipment progress">
      {STEPS.map((step) => {
        const done = reached.get(step);
        return (
          <li
            key={step}
            className={done ? "timeline-step reached" : "timeline-step"}
            aria-current={step === current ? "step" : undefined}
          >
            <span className="timeline-label">{statusLabel(step)}</span>
            {done ? (
              <span className="timeline-detail">
                {eventTime(done.when)}
                {done.location && <span className="timeline-line">{done.location}</span>}
                {done.note && <span className="timeline-line">{done.note}</span>}
              </span>
            ) : (
              <span className="timeline-detail">{confirmationMessages.notYet}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
