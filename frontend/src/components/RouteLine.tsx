import type { SavedRequest } from "../api/useQuotesScreen";

// Origin and destination as two ends of a dashed line with a small truck, each with its city, state
// and ZIP code (Slice 21, D-101). The page also holds the whole route as one sentence that only
// screen readers get, so this drawing is hidden from them.
export default function RouteLine({ request }: { request: SavedRequest }) {
  return (
    <div className="route-line" aria-hidden="true">
      <span className="route-end">
        <span className="route-city">
          {request.origin_city}, {request.origin_state}
        </span>
        <span className="route-zip">{request.origin_postal_code}</span>
      </span>
      <span className="route-track">
        <svg viewBox="0 0 28 18" className="route-truck" focusable="false">
          <rect x="1" y="3" width="14" height="10" rx="1.5" fill="#1b5faa" />
          <path d="M15 6h5l4 4v3h-9z" fill="#134a87" />
          <circle cx="7" cy="14" r="2.4" fill="#12284c" stroke="#ffffff" strokeWidth="1.2" />
          <circle cx="20" cy="14" r="2.4" fill="#12284c" stroke="#ffffff" strokeWidth="1.2" />
        </svg>
      </span>
      <span className="route-end">
        <span className="route-city">
          {request.destination_city}, {request.destination_state}
        </span>
        <span className="route-zip">{request.destination_postal_code}</span>
      </span>
    </div>
  );
}
