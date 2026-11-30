import { useParams } from "react-router";
import { useBooking } from "../api/useBooking";
import { generalMessages } from "../form/messages";

// Stands in for the confirmation screen (its own spec, built later) so that a booking has
// somewhere to go.
export default function BookingConfirmedPlaceholder() {
  const params = useParams();
  const id = /^\d+$/.test(params.id ?? "") ? Number(params.id) : null;
  const booking = useBooking(id);
  if (booking.status === "loading") return <p role="status">Loading…</p>;
  if (booking.status === "error") return <p>{generalMessages.pageFailed}</p>;
  return (
    <section className="panel">
      <h1>Booked</h1>
      <p>{booking.bookingNumber}</p>
    </section>
  );
}
