import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router";
import { useAccount } from "../account/useAccount";
import { bookQuote } from "../api/bookQuote";
import { readBooking } from "../api/bookingReads";
import type { SavedContact } from "../api/savedContacts";
import { useSavedContacts } from "../api/useSavedContacts";
import { loadQuote, useBookingScreen } from "../api/useBookingScreen";
import type { Quote, SavedRequest } from "../api/useQuotesScreen";
import { clearContactSource, contactFrom, loadContactSource } from "../booking/contactSource";
import { clearContactsLabel, contactsCopied, contactsNotCopied, mapBookingErrors } from "../booking/messages";
import { emptyBooking, type BookingValues, type ContactValues } from "../booking/types";
import { bookingMessages, validateBooking, type BookingProblems } from "../booking/validate";
import { TextAreaField, TextField } from "../components/Fields";
import RouteLine from "../components/RouteLine";
import Skeleton from "../components/Skeleton";
import ContactPicker from "../savedContacts/ContactPicker";
import { savedMessages } from "../savedContacts/messages";
import SaveContact from "../savedContacts/SaveContact";
import {
  carrierName,
  dayLabel,
  days,
  expiryShort,
  itemsSummary,
  money,
  routeSummary,
} from "../quotes/format";
import { useForm } from "./formContext";

export default function BookingPage() {
  const params = useParams();
  const id = /^\d+$/.test(params.id ?? "") ? Number(params.id) : null;
  const { state, retry } = useBookingScreen(id);
  const form = useForm();
  const navigate = useNavigate();

  if (state.status === "loading") return <Skeleton message={bookingMessages.loading} variant="panel" />;
  if (state.status === "error") {
    return (
      <section className="panel">
        <p>{bookingMessages.quoteLoadFailed}</p>
        <button type="button" onClick={retry}>
          Try again
        </button>
      </section>
    );
  }
  if (state.status === "notFound") {
    return (
      <section className="panel">
        <p>{bookingMessages.quoteNotFound}</p>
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
  const { quote, request } = state;
  const backToQuotes = () => navigate(`/requests/${quote.quote_request}/quotes`);
  const newQuotes = () => {
    form.refillFrom(request);
    navigate("/");
  };
  return (
    <section className="panel">
      <h1>Book your quote</h1>
      <Summary quote={quote} request={request} />
      {quote.bookable ? (
        <BookingForm quote={quote} onBackToQuotes={backToQuotes} onNewQuotes={newQuotes} />
      ) : (
        <div className="unbookable">
          <p className="notice error">{quote.not_bookable_reason}</p>
          <div className="actions">
            <button type="button" className="secondary" onClick={backToQuotes}>
              Back to quotes
            </button>
            <button type="button" onClick={newQuotes}>
              Get new quotes
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

function Summary({ quote, request }: { quote: Quote; request: SavedRequest }) {
  const [now] = useState(() => new Date()); // read once, so a re-render never changes the text
  return (
    <section className="summary" aria-label="Your quote">
      <p className="summary-carrier">
        <span>{carrierName(quote)}</span> <span>{money(quote.total)}</span>
      </p>
      <p>
        Delivery {dayLabel(quote.estimated_delivery_date)} ({days(quote.transit_days)})
      </p>
      {quote.bookable && <p>{expiryShort(quote.expires_at, now)}</p>}
      <RouteLine request={request} />
      <p className="sr-only">{routeSummary(request)}</p>
      <p>Pickup {dayLabel(request.pickup_date)}</p>
      <p>{itemsSummary(request.handling_units)}</p>
    </section>
  );
}

type Conflict = { message: string; unbookable: boolean };

function BookingForm({
  quote,
  onBackToQuotes,
  onNewQuotes,
}: {
  quote: Quote;
  onBackToQuotes: () => void;
  onNewQuotes: () => void;
}) {
  const navigate = useNavigate();
  const { limits } = useForm();
  const { state: account } = useAccount();
  const email = account.status === "signedIn" ? account.email : null;
  // "Book again" left a pointer to the booking whose contacts to copy (D-031); read once, here.
  const [sourceId] = useState(() => (email ? loadContactSource(email, new Date()) : null));
  const [copiedFrom, setCopiedFrom] = useState<string | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);
  const shipperBox = useRef<HTMLFieldSetElement>(null);
  // The shipper's address book (Slice 15): read once; a failure only leaves the choice lists out.
  const saved = useSavedContacts();
  const entries = saved.state.status === "ready" ? saved.state.data : [];
  const [values, setValues] = useState<BookingValues>(emptyBooking);
  const [problems, setProblems] = useState<BookingProblems>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const [sending, setSending] = useState(false);
  const busy = useRef(false); // one click sends one request, even if the button is clicked twice
  const latest = useRef(values);
  useEffect(() => {
    latest.current = values;
  });

  // Copy that booking's contacts, read from the server (D-032), unless the shipper has already
  // typed something: what they typed is never replaced (D-033). Instructions are never copied.
  useEffect(() => {
    if (email === null || sourceId === null) return;
    let cancelled = false;
    readBooking(sourceId).then((read) => {
      if (cancelled) return;
      if (read.kind === "ok") {
        const now = latest.current;
        const empty = [now.shipper, now.receiver].every((c) => !c.name && !c.phone && !c.email);
        if (!empty) return;
        const shipper = contactFrom(read.data.shipper_contact);
        const receiver = contactFrom(read.data.receiver_contact);
        if (shipper && receiver) {
          setValues((v) => ({ ...v, shipper, receiver }));
          setCopiedFrom(read.data.booking_number);
          return;
        }
      }
      if (read.kind === "notFound") clearContactSource(email);
      setCopyFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, [email, sourceId]);

  const max = limits.text.special_instructions_max;

  function clearProblem(key: string) {
    setProblems((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  // "Clear contacts" (D-035): the six contact fields, their messages, the note and the pointer
  // go; what was typed under Special instructions stays. The cursor goes to the first field.
  function clearContacts() {
    setValues((v) => ({ ...v, shipper: emptyBooking().shipper, receiver: emptyBooking().receiver }));
    setProblems((current) =>
      Object.fromEntries(
        Object.entries(current).filter(([key]) => !/^(shipper|receiver)\./.test(key)),
      ),
    );
    setCopiedFrom(null);
    if (email) clearContactSource(email);
    shipperBox.current?.querySelector("input")?.focus();
  }

  // Choosing a saved contact replaces that one contact's three fields, and only those (D-055).
  // The copied-from note, the pointer and the instructions are left alone.
  function pickSaved(side: "shipper" | "receiver", entry: SavedContact) {
    setValues((v) => ({
      ...v,
      [side]: { name: entry.name, phone: entry.phone, email: entry.email },
    }));
    setProblems((current) =>
      Object.fromEntries(Object.entries(current).filter(([key]) => !key.startsWith(`${side}.`))),
    );
  }

  function setContact(side: "shipper" | "receiver", field: keyof ContactValues, value: string) {
    setValues((v) => ({ ...v, [side]: { ...v[side], [field]: value } }));
    clearProblem(`${side}.${field}`);
  }

  async function send() {
    setGeneral(null);
    setConflict(null);
    const result = await bookQuote(quote.id, latest.current);
    if (result.kind === "ok") {
      if (email) clearContactSource(email); // the repeat booking is made
      // Replace the booking screen in the history, so Back skips it.
      navigate(`/bookings/${result.id}`, { replace: true });
      return;
    }
    if (result.kind === "invalid") {
      const mapped = mapBookingErrors(result.body);
      setProblems(mapped.problems);
      setGeneral(mapped.general);
    } else if (result.kind === "conflict") {
      setConflict({ message: result.message, unbookable: false });
      const read = await loadQuote(quote.id);
      if (read.kind === "ok" && !read.quote.bookable) {
        setConflict({ message: result.message, unbookable: true });
      }
    } else {
      setGeneral(bookingMessages.bookFailed);
    }
    setSending(false);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy.current) return;
    const found = validateBooking(latest.current, limits);
    setProblems(found);
    if (Object.keys(found).length > 0) return;
    busy.current = true;
    setSending(true);
    send().finally(() => {
      busy.current = false;
    });
  }

  const contact = (side: "shipper" | "receiver", legend: string) => (
    <fieldset ref={side === "shipper" ? shipperBox : undefined}>
      <legend>{legend}</legend>
      {entries.length > 0 && (
        <ContactPicker entries={entries} onPick={(entry) => pickSaved(side, entry)} />
      )}
      <TextField
        label="Name"
        value={values[side].name}
        error={problems[`${side}.name`]}
        onChange={(v) => setContact(side, "name", v)}
      />
      <TextField
        label="Phone"
        type="tel"
        value={values[side].phone}
        error={problems[`${side}.phone`]}
        onChange={(v) => setContact(side, "phone", v)}
      />
      <TextField
        label="Email"
        type="email"
        value={values[side].email}
        error={problems[`${side}.email`]}
        onChange={(v) => setContact(side, "email", v)}
      />
      <SaveContact
        contact={values[side]}
        onSaved={(entry) => saved.setEntries((list) => [...list, entry])}
        onProblems={(found) =>
          setProblems((current) => {
            const next = { ...current };
            for (const [field, text] of Object.entries(found)) {
              if (text) next[`${side}.${field}`] = text;
            }
            return next;
          })
        }
      />
    </fieldset>
  );

  const message = conflict?.message || general;
  return (
    <form className="form" noValidate onSubmit={submit}>
      {message && (
        <p role="alert" className="notice error">
          {message}
        </p>
      )}
      {copiedFrom && (
        <p role="status" className="notice contacts-note">
          {contactsCopied(copiedFrom)}{" "}
          <button type="button" className="link-button" onClick={clearContacts}>
            {clearContactsLabel}
          </button>
        </p>
      )}
      {copyFailed && (
        <p role="status" className="notice">
          {contactsNotCopied}
        </p>
      )}
      {saved.state.status === "error" && (
        <p role="status" className="notice">
          {savedMessages.loadFailed}
        </p>
      )}
      {contact("shipper", "Shipper contact")}
      {contact("receiver", "Receiver contact")}
      <TextAreaField
        label="Special instructions (optional)"
        value={values.instructions}
        error={problems.instructions}
        note={`${values.instructions.length} of ${max}`}
        onChange={(v) => {
          setValues((current) => ({ ...current, instructions: v }));
          clearProblem("instructions");
        }}
      />
      <div className="actions">
        <button type="button" className="secondary" onClick={onBackToQuotes}>
          Back to quotes
        </button>
        {conflict?.unbookable ? (
          <button type="button" onClick={onNewQuotes}>
            Get new quotes
          </button>
        ) : (
          <button type="submit">{sending ? "Booking…" : `Book for ${money(quote.total)}`}</button>
        )}
      </div>
    </form>
  );
}
