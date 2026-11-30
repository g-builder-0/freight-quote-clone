import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { cancelBooking, mapCancelErrors } from "../api/cancelBooking";
import type { Booking } from "../api/bookingReads";
import { TextAreaField } from "../components/Fields";
import { confirmationMessages, reasonTooLong } from "./messages";

const FOCUSABLE = "textarea, button:not(:disabled), [href], input, select";

// The cancel dialog: a required reason, then "Cancel booking". Escape or "Keep booking" closes it
// (the page returns the focus to the button that opened it). Tab stays inside while it is open.
export default function CancelDialog({
  bookingId,
  bookingNumber,
  max,
  onClose,
  onCancelled,
  onConflict,
}: {
  bookingId: number;
  bookingNumber: string;
  max: number;
  onClose: () => void;
  onCancelled: (booking: Booking) => void;
  onConflict: () => Promise<void>;
}) {
  const titleId = useId();
  const box = useRef<HTMLDivElement>(null);
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState<string | undefined>();
  const [general, setGeneral] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const busy = useRef(false); // one click sends one request, even if the button is clicked twice
  const latest = useRef(reason);
  useEffect(() => {
    latest.current = reason;
  });
  useEffect(() => {
    box.current?.querySelector("textarea")?.focus();
  }, []);

  async function send(text: string) {
    setGeneral(null);
    const result = await cancelBooking(bookingId, text);
    if (result.kind === "ok") {
      onCancelled(result.booking);
      return;
    }
    if (result.kind === "invalid") {
      const mapped = mapCancelErrors(result.body);
      setProblem(mapped.reason ?? undefined);
      setGeneral(mapped.general);
    } else if (result.kind === "conflict" && result.message) {
      setGeneral(result.message);
      setSending(false);
      await onConflict();
    } else {
      setGeneral(confirmationMessages.cancelFailed);
    }
    setSending(false);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy.current) return;
    const text = latest.current.trim();
    if (!text) {
      setProblem(confirmationMessages.reasonMissing);
      return;
    }
    if (text.length > max) {
      setProblem(reasonTooLong(max));
      return;
    }
    setProblem(undefined);
    busy.current = true;
    setSending(true);
    send(text).finally(() => {
      busy.current = false;
    });
  }

  function keyDown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== "Tab") return;
    const items = Array.from(box.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="dialog"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={keyDown}
      >
        <h2 id={titleId}>Cancel booking {bookingNumber}?</h2>
        <p>{confirmationMessages.cancelBody}</p>
        <form noValidate onSubmit={submit}>
          {general && (
            <p role="alert" className="notice error">
              {general}
            </p>
          )}
          <TextAreaField
            label="Reason for cancelling"
            value={reason}
            error={problem}
            note={`${reason.length} of ${max}`}
            onChange={(value) => {
              setReason(value);
              setProblem(undefined);
            }}
          />
          <div className="actions">
            <button type="button" className="secondary" onClick={onClose}>
              Keep booking
            </button>
            <button type="submit">{sending ? "Cancelling…" : "Cancel booking"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
