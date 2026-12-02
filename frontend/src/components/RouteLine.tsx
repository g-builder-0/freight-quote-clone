import type { SavedRequest } from "../api/useQuotesScreen";

// Origin and destination as two dots on a dashed line with a small truck. Decoration: the full
// route is written beside it, so this is hidden from screen readers.
export default function RouteLine({ request }: { request: SavedRequest }) {
  return (
    <div className="route-line" aria-hidden="true">
      <span className="route-end">
        {request.origin_city}, {request.origin_state}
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
        {request.destination_city}, {request.destination_state}
      </span>
    </div>
  );
}
