import { useEffect, useRef } from "react";
import type { Quote, SavedRequest } from "../api/useQuotesScreen";
import { carrierName, dayLabel, days, expiryLong, money } from "./format";

// The details pop-up for one quote. Escape or Close closes it; the page returns focus to the card.
export default function QuoteDetails({
  quote,
  request,
  onClose,
  onBook,
  onNewQuotes,
}: {
  quote: Quote;
  request: SavedRequest;
  onClose: () => void;
  onBook: () => void;
  onNewQuotes: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.focus();
  }, []);
  const name = carrierName(quote);

  const itemNumber = (unitId: number) => {
    const index = request.handling_units.findIndex((u) => u.id === unitId);
    return index + 1;
  };

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-label={`Quote details: ${name}`}
        tabIndex={-1}
        className="dialog"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.stopPropagation();
            onClose();
          }
        }}
      >
        <h2>{name}</h2>
        <p>Quote {quote.id}</p>
        <p>Pickup {dayLabel(request.pickup_date)}</p>
        <p>
          Delivery {dayLabel(quote.estimated_delivery_date)} ({days(quote.transit_days)})
        </p>
        {quote.bookable ? (
          <p>{expiryLong(quote.expires_at)}</p>
        ) : (
          <p className="not-bookable">{quote.not_bookable_reason}</p>
        )}
        <ul className="detail-lines">
          {quote.line_items.map((item, index) => (
            <li key={index}>
              <span>{item.description}</span>
              <span>{money(item.amount)}</span>
              {item.source === "auto" && item.reason && <p>Added because: {item.reason}</p>}
            </li>
          ))}
          <li className="total">
            <span>Total</span>
            <span>{money(quote.total)}</span>
          </li>
        </ul>
        <ul className="unit-classes">
          {quote.unit_classes.map((unit) => (
            <li key={unit.handling_unit}>
              Item {itemNumber(unit.handling_unit)}: freight class {unit.freight_class}
            </li>
          ))}
        </ul>
        <div className="actions">
          {quote.bookable ? (
            <button type="button" onClick={onBook}>
              Book this quote
            </button>
          ) : (
            <button type="button" onClick={onNewQuotes}>
              Get new quotes
            </button>
          )}
          <button type="button" className="secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
