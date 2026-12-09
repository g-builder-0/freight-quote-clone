import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useAccount } from "../account/useAccount";
import { copyShipmentToDraft } from "../api/bookAgain";
import {
  hasFilters,
  isRealDay,
  isStatus,
  NO_FILTERS,
  STATUSES,
  useShipments,
  type Shipment,
  type ShipmentErrors,
  type ShipmentFilters,
} from "../api/shipmentReads";
import Skeleton from "../components/Skeleton";
import { statusLabel } from "../confirmation/format";
import { dayLabel, itemsSummary, money } from "../quotes/format";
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

// What the address asks for. A status or a day the page does not know is treated as not asked;
// the words are passed on as they are and the API says if there are too many (Slice 14, D-041).
function filtersFrom(params: URLSearchParams): ShipmentFilters {
  const statusParam = params.get("status");
  const day = (name: string) => {
    const value = params.get(name);
    return value !== null && isRealDay(value) ? value : "";
  };
  return {
    status: isStatus(statusParam) ? statusParam : null,
    search: (params.get("search") ?? "").trim(),
    pickupFrom: day("pickup_from"),
    pickupTo: day("pickup_to"),
  };
}

// The address for a page and filters: what is not asked is left out, page 1 too.
function addressFor(page: number, filters: ShipmentFilters): URLSearchParams {
  const next = new URLSearchParams();
  if (filters.status) next.set("status", filters.status);
  if (filters.search) next.set("search", filters.search);
  if (filters.pickupFrom) next.set("pickup_from", filters.pickupFrom);
  if (filters.pickupTo) next.set("pickup_to", filters.pickupTo);
  if (page > 1) next.set("page", String(page));
  return next;
}

// What is typed into the three boxes of the search form; it counts only once it is searched.
type Draft = { search: string; from: string; to: string };
const draftOf = (filters: ShipmentFilters): Draft => ({
  search: filters.search,
  from: filters.pickupFrom,
  to: filters.pickupTo,
});

export default function ShipmentsPage() {
  const [params, setParams] = useSearchParams();
  const page = pageFrom(params.get("page"));
  const filters = filtersFrom(params);
  const { state, retry } = useShipments(page, filters);
  const [draft, setDraft] = useState<Draft>(draftOf(filters));
  const [seen, setSeen] = useState(JSON.stringify(draftOf(filters)));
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

  // When the address changes by any other way (Back, a link, Clear filters) the boxes show what
  // the address asks for. This happens while drawing, so the boxes never show a stale answer and
  // searching (which makes the address equal to the boxes) never moves the cursor.
  const applied = JSON.stringify(draftOf(filters));
  if (applied !== seen) {
    setSeen(applied);
    setDraft(draftOf(filters));
  }

  // The address is the single place the page and the filters live, so a reload or a shared link
  // shows the same list. A change that leaves the address as it was does nothing.
  function go(nextPage: number, next: ShipmentFilters) {
    const address = addressFor(nextPage, next);
    if (address.toString() !== params.toString()) setParams(address);
  }

  // What the shipper sees in the boxes is what is listed: any control applies the typed words and
  // days with it, and goes back to page 1.
  const typed = (): ShipmentFilters => ({
    ...filters,
    search: draft.search.trim(),
    pickupFrom: draft.from,
    pickupTo: draft.to,
  });

  function search(event: FormEvent) {
    event.preventDefault();
    go(1, typed());
  }

  function clearFilters() {
    setDraft(draftOf(NO_FILTERS));
    go(1, NO_FILTERS);
  }

  const errors: ShipmentErrors = state.status === "invalid" ? state.errors : {};

  return (
    <section className="panel shipments">
      <div className="shipments-head">
        <h1>My shipments</h1>
      </div>
      <form className="shipments-search" role="search" aria-label="Search shipments" onSubmit={search}>
        <div className="shipments-field shipments-words">
          <label htmlFor="shipments-search">Search</label>
          <input
            id="shipments-search"
            type="search"
            maxLength={100}
            placeholder="City, carrier or booking number"
            value={draft.search}
            aria-invalid={errors.search ? true : undefined}
            aria-describedby={errors.search ? "shipments-search-error" : undefined}
            onChange={(e) => setDraft({ ...draft, search: e.target.value })}
          />
          {errors.search && (
            <p id="shipments-search-error" role="alert" className="field-error">
              {errors.search}
            </p>
          )}
        </div>
        <div className="shipments-field">
          <label htmlFor="shipments-from">Pickup from</label>
          <input
            id="shipments-from"
            type="date"
            value={draft.from}
            aria-invalid={errors.pickup_from ? true : undefined}
            aria-describedby={errors.pickup_from ? "shipments-from-error" : undefined}
            onChange={(e) => setDraft({ ...draft, from: e.target.value })}
          />
          {errors.pickup_from && (
            <p id="shipments-from-error" role="alert" className="field-error">
              {errors.pickup_from}
            </p>
          )}
        </div>
        <div className="shipments-field">
          <label htmlFor="shipments-to">Pickup to</label>
          <input
            id="shipments-to"
            type="date"
            value={draft.to}
            aria-invalid={errors.pickup_to ? true : undefined}
            aria-describedby={errors.pickup_to ? "shipments-to-error" : undefined}
            onChange={(e) => setDraft({ ...draft, to: e.target.value })}
          />
          {errors.pickup_to && (
            <p id="shipments-to-error" role="alert" className="field-error">
              {errors.pickup_to}
            </p>
          )}
        </div>
        <div className="shipments-field">
          <label htmlFor="shipments-status">Status</label>
          <select
            id="shipments-status"
            value={filters.status ?? ""}
            onChange={(e) =>
              go(1, { ...typed(), status: isStatus(e.target.value) ? e.target.value : null })
            }
          >
            <option value="">All</option>
            {STATUSES.map((value) => (
              <option key={value} value={value}>
                {statusLabel(value)}
              </option>
            ))}
          </select>
        </div>
        <div className="shipments-search-actions">
          <button type="submit">Search</button>
          <button
            type="button"
            className="secondary"
            disabled={!hasFilters(filters) && draft.search === "" && draft.from === "" && draft.to === ""}
            onClick={clearFilters}
          >
            Clear filters
          </button>
        </div>
      </form>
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
          <button type="button" onClick={() => go(1, filters)}>
            Go to the first page
          </button>
        </div>
      )}
      {state.status === "ready" && state.data.results.length === 0 && (
        <div className="shipments-empty">
          {!hasFilters(filters) ? (
            <>
              <p>{shipmentMessages.empty}</p>
              <Link to="/" className="button-link">
                Start a quote
              </Link>
            </>
          ) : (
            <p>{shipmentMessages.noneMatch}</p>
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
              onClick={() => go(page - 1, filters)}
            >
              Previous
            </button>
            <span>Page {page}</span>
            <button
              type="button"
              className="secondary"
              disabled={!state.data.next}
              onClick={() => go(page + 1, filters)}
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
          <span>{itemsSummary(shipment.items)}</span>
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
