import { useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { useQuotesScreen, type Quote, type SavedRequest } from "../api/useQuotesScreen";
import Skeleton from "../components/Skeleton";
import RouteLine from "../components/RouteLine";
import CarrierLogo from "../quotes/CarrierLogo";
import { badgesByQuote } from "../quotes/badges";
import QuoteDetails from "../quotes/QuoteDetails";
import {
  carrierName,
  dayLabel,
  days,
  expiryShort,
  groupByDelivery,
  itemsSummary,
  money,
  routeSummary,
} from "../quotes/format";
import { useForm } from "./formContext";

const MESSAGES = {
  loading: "Loading your quotes…",
  failed: "We could not load your quotes. Please try again.",
  notFound: "We could not find this quote request.",
  empty: "No quotes were made for this request.",
};

export default function QuotesPage() {
  const params = useParams();
  const id = /^\d+$/.test(params.id ?? "") ? Number(params.id) : null;
  const { state, retry } = useQuotesScreen(id);
  const form = useForm();
  const navigate = useNavigate();

  const toForm = (action: () => void) => {
    action();
    navigate("/");
  };

  if (state.status === "loading") return <Skeleton message={MESSAGES.loading} variant="cards" />;
  if (state.status === "error") {
    return (
      <section className="panel">
        <p>{MESSAGES.failed}</p>
        <button type="button" onClick={retry}>
          Try again
        </button>
      </section>
    );
  }
  if (state.status === "notFound") {
    return (
      <section className="panel">
        <p>{MESSAGES.notFound}</p>
        <button type="button" onClick={() => toForm(form.startBlank)}>
          Start a new quote
        </button>
      </section>
    );
  }
  if (state.status === "empty") {
    return (
      <section className="panel">
        <p>{MESSAGES.empty}</p>
        <button type="button" onClick={() => toForm(() => form.refillFrom(state.request))}>
          Get new quotes
        </button>
      </section>
    );
  }
  return (
    <QuotesList
      request={state.request}
      quotes={state.quotes}
      onChangeShipment={() => toForm(() => form.keepOrRefillFrom(state.request))}
      onNewQuotes={() => toForm(() => form.refillFrom(state.request))}
    />
  );
}

function QuotesList({
  request,
  quotes,
  onChangeShipment,
  onNewQuotes,
}: {
  request: SavedRequest;
  quotes: Quote[];
  onChangeShipment: () => void;
  onNewQuotes: () => void;
}) {
  const navigate = useNavigate();
  const [open, setOpen] = useState<Quote | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [now] = useState(() => new Date()); // read once, so a re-render never changes the text
  const badges = badgesByQuote(quotes);

  function close() {
    setOpen(null);
    opener.current?.focus();
  }

  return (
    <>
      <section className="panel">
        <h1>Your quotes</h1>
        <section className="summary" aria-label="Your shipment">
          <RouteLine request={request} />
          <p className="sr-only">{routeSummary(request)}</p>
          <p>Pickup {dayLabel(request.pickup_date)}</p>
          <p>{itemsSummary(request.handling_units)}</p>
          <button type="button" className="secondary" onClick={onChangeShipment}>
            Change shipment
          </button>
        </section>
      </section>
      <div className="date-grid">
        {groupByDelivery(quotes).map((group) => (
          <section key={group.date} className="date-column" aria-labelledby={`d-${group.date}`}>
            <h2 id={`d-${group.date}`}>{dayLabel(group.date)}</h2>
            {group.quotes.map((quote) => (
              <div key={quote.id} className="quote-item">
                <button
                  type="button"
                  className={quote.bookable ? "quote-card" : "quote-card dimmed"}
                  onClick={(event) => {
                    opener.current = event.currentTarget;
                    setOpen(quote);
                  }}
                >
                  <span className="carrier">
                    <CarrierLogo name={carrierName(quote)} />
                    {carrierName(quote)}
                  </span>
                  <span className="total-price">{money(quote.total)}</span>
                  <span className="transit">{days(quote.transit_days)}</span>
                  {quote.bookable ? (
                    <span
                      className={
                        expiryShort(quote.expires_at, now) === "Expires today" ? "expiry soon" : "expiry"
                      }
                    >
                      {expiryShort(quote.expires_at, now)}
                    </span>
                  ) : (
                    <span className="reason">{quote.not_bookable_reason}</span>
                  )}
                  {badges.has(quote.id) && (
                    <span className="badges">
                      {badges.get(quote.id)?.map((badge) => (
                        <span
                          key={badge}
                          className={badge === "Fastest" ? "badge fastest" : "badge lowest"}
                        >
                          {badge}
                        </span>
                      ))}
                    </span>
                  )}
              
                </button>
                {quote.bookable && (
                  <button
                    type="button"
                    className="book-quick"
                    aria-label={`Book ${carrierName(quote)}, ${money(quote.total)}`}
                    onClick={() => navigate(`/quotes/${quote.id}/book`)}
                  >
                    Book
                  </button>
                )}
              </div>
            ))}
          </section>
        ))}
      </div>
      {open && (
        <QuoteDetails
          quote={open}
          request={request}
          onClose={close}
          onBook={() => navigate(`/quotes/${open.id}/book`)}
          onNewQuotes={onNewQuotes}
        />
      )}
    </>
  );
}
