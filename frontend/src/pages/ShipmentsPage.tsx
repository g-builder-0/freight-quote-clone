import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useAccount } from "../account/useAccount";
import { copyShipmentToDraft } from "../api/bookAgain";
import { isStatus, STATUSES, useShipments, type Shipment, type Status } from "../api/shipmentReads";
import Skeleton from "../components/Skeleton";
import { statusLabel } from "../confirmation/format";
import { dayLabel, money } from "../quotes/format";
import { shipmentCount, shipmentMessages } from "../shipments/messages";

// A page number from the address: a whole number from 1; anything else is page 1.
function pageFrom(value: string | null): number {
  return value !== null && /^[1-9]\d*$/.test(value) ? Number(value) : 1;
}

// "Booked Nov 25": the day the booking was made, on the shipper's own clock.
function bookedOn(instant: string): string {
  const day = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(
    new Date(instant),
  );
  return `Booked ${day}`;
}

export default function ShipmentsPage() {
  const [params, setParams] = useSearchParams();
  const page = pageFrom(params.get("page"));
  const statusParam = params.get("status");
  const status: Status | null = isStatus(statusParam) ? statusParam : null;
  const { state, retry } = useShipments(page, status);
  const navigate = useNavigate();
  const { state: account } = useAccount();
  const [copying, setCopying] = useState<number | null>(null); // the booking being copied
  const [copyMessage, setCopyMessage] = useState<string | null>(null);

  // "Book again": keep that shipment's request as the form's draft, then open the form. The
  // buttons are disabled while one is working, so one press makes one request.
  async function bookAgain(shipment: Shipment) {
    if (account.status !== "signedIn") return;
    setCopying(shipment.id);
    setCopyMessage(null);
    const result = await copyShipmentToDraft(account.email, shipment.quote_request, shipment.id);
    setCopying(null);
    if (result === "copied") navigate("/", { state: { copiedFrom: shipment.booking_number } });
    else
      setCopyMessage(
        result === "notFound" ? shipmentMessages.copyNotFound : shipmentMessages.copyFailed,
      );
  }

  // The address is the single place the page and the status live, so a reload or a shared link
  // shows the same list. Page 1 and "All" are left out of it.
  function go(nextPage: number, nextStatus: Status | null) {
    const next = new URLSearchParams();
    if (nextStatus) next.set("status", nextStatus);
    if (nextPage > 1) next.set("page", String(nextPage));
    setParams(next);
  }

  return (
    <section className="panel shipments">
      <div className="shipments-head">
        <h1>My shipments</h1>
        <label className="shipments-filter">
          Status
          <select
            value={status ?? ""}
            onChange={(e) => go(1, isStatus(e.target.value) ? e.target.value : null)}
          >
            <option value="">All</option>
            {STATUSES.map((value) => (
              <option key={value} value={value}>
                {statusLabel(value)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {state.status === "loading" && <Skeleton message={shipmentMessages.loading} variant="panel" />}
      {state.status === "error" && (
        <div>
          <p>{shipmentMessages.loadFailed}</p>
          <button type="button" onClick={retry}>
            Try again
          </button>
        </div>
      )}
      {state.status === "notFound" && (
        <div>
          <p>{shipmentMessages.noSuchPage}</p>
          <button type="button" onClick={() => go(1, status)}>
            Go to the first page
          </button>
        </div>
      )}
      {state.status === "ready" && state.data.results.length === 0 && (
        <div className="shipments-empty">
          {status === null ? (
            <>
              <p>{shipmentMessages.empty}</p>
              <Link to="/" className="button-link">
                Start a quote
              </Link>
            </>
          ) : (
            <>
              <p>{shipmentMessages.noneMatch}</p>
              <button type="button" onClick={() => go(1, null)}>
                Show all shipments
              </button>
            </>
          )}
        </div>
      )}
      {state.status === "ready" && state.data.results.length > 0 && (
        <>
          <p className="shipments-count">{shipmentCount(state.data.count)}</p>
          {copyMessage && (
            <p role="alert" className="field-error">
              {copyMessage}
            </p>
          )}
          <ul className="shipment-list">
            {state.data.results.map((shipment) => (
              <ShipmentRow
                key={shipment.id}
                shipment={shipment}
                busy={copying !== null}
                copying={copying === shipment.id}
                onBookAgain={() => bookAgain(shipment)}
              />
            ))}
          </ul>
          <nav className="shipments-pages" aria-label="Pages">
            <button
              type="button"
              className="secondary"
              disabled={!state.data.previous}
              onClick={() => go(page - 1, status)}
            >
              Previous
            </button>
            <span>Page {page}</span>
            <button
              type="button"
              className="secondary"
              disabled={!state.data.next}
              onClick={() => go(page + 1, status)}
            >
              Next
            </button>
          </nav>
        </>
      )}
    </section>
  );
}

function ShipmentRow({
  shipment,
  busy,
  copying,
  onBookAgain,
}: {
  shipment: Shipment;
  busy: boolean;
  copying: boolean;
  onBookAgain: () => void;
}) {
  return (
    <li className="shipment-item">
      <Link to={`/bookings/${shipment.id}`} className="shipment-row">
        <span className="shipment-number">{shipment.booking_number}</span>
        <span className={`shipment-status status-${shipment.status}`}>
          {statusLabel(shipment.status)}
        </span>
        <span className="shipment-route">
          {shipment.origin.city}, {shipment.origin.state} → {shipment.destination.city},{" "}
          {shipment.destination.state}
        </span>
        <span className="shipment-meta">
          <span>{shipment.carrier.name}</span>
          <span>Pickup {dayLabel(shipment.pickup_date)}</span>
          <span>{bookedOn(shipment.booked_at)}</span>
        </span>
        <span className="shipment-total">{money(shipment.confirmation_total)}</span>
      </Link>
      <button
        type="button"
        className="secondary book-again"
        aria-label={`Book again: ${shipment.booking_number}`}
        disabled={busy}
        onClick={onBookAgain}
      >
        {copying ? "Copying…" : "Book again"}
      </button>
    </li>
  );
}
