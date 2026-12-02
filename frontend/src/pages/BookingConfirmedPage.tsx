import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { readBillOfLading, readBooking, type Booking } from "../api/bookingReads";
import { useLoaded, type Read } from "../api/useLoaded";
import { loadQuote, loadRequest } from "../api/useBookingScreen";
import type { SavedRequest } from "../api/useQuotesScreen";
import Skeleton from "../components/Skeleton";
import CancelDialog from "../confirmation/CancelDialog";
import { confirmationMessages } from "../confirmation/messages";
import { carrierNameOf, statusLabel } from "../confirmation/format";
import StatusTimeline from "../confirmation/StatusTimeline";
import { dayLabel, money } from "../quotes/format";
import { useForm } from "./formContext";

type Confirmation = {
  booking: Booking;
  pickup: string | null; // from the bill of lading; null when it could not be read
  delivery: string | null; // from the quote; null when it could not be read
  request: SavedRequest | null; // for "Get new quotes"; null when it could not be read
};

// Reads the booking, then the bill of lading (a booking that is not cancelled) and the quote together,
// then the quote's request. A date or the request that cannot be read does not stop the page.
async function loadConfirmation(id: number): Promise<Read<Confirmation>> {
  const found = await readBooking(id);
  if (found.kind !== "ok") return found;
  const booking = found.data;
  const [bol, quote] = await Promise.all([
    booking.status !== "cancelled" ? readBillOfLading(id) : Promise.resolve(null),
    loadQuote(booking.quote),
  ]);
  const request = quote.kind === "ok" ? await loadRequest(quote.quote.quote_request) : null;
  return {
    kind: "ok",
    data: {
      booking,
      pickup: bol?.kind === "ok" ? bol.data.pickup_date : null,
      delivery: quote.kind === "ok" ? quote.quote.estimated_delivery_date : null,
      request: request?.kind === "ok" ? request.request : null,
    },
  };
}

export default function BookingConfirmedPage() {
  const params = useParams();
  const id = /^\d+$/.test(params.id ?? "") ? Number(params.id) : null;
  const { state, retry } = useLoaded(id, loadConfirmation);
  const form = useForm();
  const navigate = useNavigate();

  if (state.status === "loading") return <Skeleton message={confirmationMessages.loading} variant="panel" />;
  if (state.status === "error") {
    return (
      <section className="panel">
        <p>{confirmationMessages.loadFailed}</p>
        <button type="button" onClick={retry}>
          Try again
        </button>
      </section>
    );
  }
  if (state.status === "notFound" || id === null) {
    return (
      <section className="panel">
        <p>{confirmationMessages.notFound}</p>
        <button
          type="button"
          onClick={() => {
            form.startBlank();
            navigate("/");
          }}
        >
          Start a new quote
        </button>
      </section>
    );
  }
  return <Page id={id} data={state.data} />;
}

function Page({ id, data }: { id: number; data: Confirmation }) {
  const form = useForm();
  const navigate = useNavigate();
  const [updated, setUpdated] = useState<Booking | null>(null);
  const [asking, setAsking] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const changedHere = useRef(false);

  const booking = updated ?? data.booking;
  const cancelled = booking.status === "cancelled";
  useEffect(() => {
    // After the status changed here the button that had the focus is gone; the heading takes it.
    if (changedHere.current) heading.current?.focus();
  }, [booking.status]);

  function applyCancelled(next: Booking) {
    changedHere.current = true;
    setUpdated(next);
    setAsking(false);
  }

  function close() {
    setAsking(false);
    opener.current?.focus();
  }

  async function reread() {
    const again = await readBooking(id);
    // The booking changed since this page was read (cancelled, or picked up): show it as it is now.
    if (again.kind === "ok" && again.data.status !== booking.status) applyCancelled(again.data);
  }

  function newQuotes() {
    if (data.request) form.refillFrom(data.request);
    else form.startBlank();
    navigate("/");
  }

  const unavailable = confirmationMessages.dateUnavailable;
  const carrier = carrierNameOf(booking.carrier);
  return (
    <section className="panel">
      <h1 ref={heading} tabIndex={-1}>
        {statusLabel(booking.status)}
      </h1>
      <p className="booking-number">{booking.booking_number}</p>
      {cancelled ? (
        <>
          <p>Reason: {booking.cancel_reason}</p>
          <div className="actions">
            <Link className="button secondary" to={`/bookings/${id}/bill-of-lading`}>
              Bill of lading
            </Link>
            <button type="button" onClick={newQuotes}>
              Get new quotes
            </button>
          </div>
          <p className="hint">{confirmationMessages.noLabels}</p>
        </>
      ) : (
        <>
          <dl className="facts">
            <div>
              <dt>Carrier</dt>
              <dd>{carrier}</dd>
            </div>
            <div>
              <dt>Pickup</dt>
              <dd>{data.pickup ? dayLabel(data.pickup) : unavailable}</dd>
            </div>
            <div>
              <dt>Estimated delivery</dt>
              <dd>{data.delivery ? dayLabel(data.delivery) : unavailable}</dd>
            </div>
            <div>
              <dt>Total</dt>
              <dd>{money(booking.confirmation_total)}</dd>
            </div>
          </dl>
          <StatusTimeline booking={booking} />
          <div className="actions">
            <Link className="button secondary" to={`/bookings/${id}/bill-of-lading`}>
              Bill of lading
            </Link>
            <Link className="button secondary" to={`/bookings/${id}/labels`}>
              Pallet labels
            </Link>
          </div>
          {booking.status === "booked" && (
            <p>
              <button ref={opener} type="button" className="link" onClick={() => setAsking(true)}>
                Cancel booking
              </button>
            </p>
          )}
        </>
      )}
      {asking && (
        <CancelDialog
          bookingId={id}
          bookingNumber={booking.booking_number}
          max={form.limits.text.cancel_reason_max}
          onClose={close}
          onCancelled={applyCancelled}
          onConflict={reread}
        />
      )}
    </section>
  );
}
