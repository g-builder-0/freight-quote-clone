import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { HELP_TEXTS, type HelpTopic } from "./helpTexts";

// A "?" button that opens a small help box. Opens from a mouse or the keyboard (Enter or Space
// on the button), closes with Escape or Close, and returns focus to the button.
export default function HelpPopup({ topic, children }: { topic: HelpTopic; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (open) dialog.current?.focus();
  }, [open]);

  function close() {
    setOpen(false);
    button.current?.focus();
  }

  return (
    <span
      className="help"
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.stopPropagation();
          close();
        }
      }}
    >
      <button
        ref={button}
        type="button"
        className="help-button"
        aria-label={`Help: ${topic}`}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => (open ? close() : setOpen(true))}
      >
        ?
      </button>
      {open && (
        <div ref={dialog} id={id} role="dialog" aria-label={topic} tabIndex={-1} className="help-box">
          <p>{HELP_TEXTS[topic]}</p>
          {children}
          <button type="button" className="secondary" onClick={close}>
            Close
          </button>
        </div>
      )}
    </span>
  );
}
