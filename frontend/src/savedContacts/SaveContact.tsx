import { useRef, useState, type KeyboardEvent } from "react";
import {
  createSavedContact,
  mapSavedContactErrors,
  type SavedContact,
} from "../api/savedContacts";
import type { ContactValues } from "../booking/types";
import { TextField } from "../components/Fields";
import { savedMessages } from "./messages";

type ContactProblems = Partial<Record<keyof ContactValues, string>>;

// "Save to contacts" under one contact of the booking form: asks for a label, then stores the
// three fields as typed. It never books and never touches the form (D-055). The label's own
// messages show beside the label; the API's messages for the name, phone and email go back to the
// form through `onProblems`, so they show beside those fields.
export default function SaveContact({
  contact,
  onSaved,
  onProblems,
}: {
  contact: ContactValues;
  onSaved: (entry: SavedContact) => void;
  onProblems: (problems: ContactProblems) => void;
}) {
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [labelError, setLabelError] = useState<string | null>(null);
  const [general, setGeneral] = useState<string | null>(null);
  const [savedAs, setSavedAs] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false); // one click saves once, even if the button is clicked twice

  async function save() {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setLabelError(null);
    setGeneral(null);
    const result = await createSavedContact({ label, ...contact });
    busy.current = false;
    setSaving(false);
    if (result.kind === "ok") {
      setOpen(false);
      setLabel("");
      setSavedAs(result.contact.label);
      onSaved(result.contact);
      return;
    }
    if (result.kind === "invalid") {
      const errors = mapSavedContactErrors(result.body);
      setLabelError(errors.label ?? null);
      setGeneral(errors.general ?? null);
      onProblems({ name: errors.name, phone: errors.phone, email: errors.email });
      if (!errors.label && !errors.general && !errors.name && !errors.phone && !errors.email) {
        setGeneral(savedMessages.saveFailed);
      }
      return;
    }
    setGeneral(savedMessages.saveFailed);
  }

  // Enter in the label field saves; it must not send the booking form around it.
  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Enter" && (event.target as HTMLElement).tagName === "INPUT") {
      event.preventDefault();
      void save();
    }
  }

  return (
    <div className="save-contact" onKeyDown={onKeyDown}>
      {open ? (
        <>
          <TextField
            label={savedMessages.labelField}
            value={label}
            error={labelError ?? undefined}
            onChange={(value) => {
              setLabel(value);
              setLabelError(null);
            }}
          />
          <div className="actions">
            <button type="button" disabled={saving} onClick={() => void save()}>
              {savedMessages.save}
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setOpen(false);
                setLabelError(null);
                setGeneral(null);
              }}
            >
              {savedMessages.cancel}
            </button>
          </div>
        </>
      ) : (
        <button
          type="button"
          className="secondary"
          onClick={() => {
            setSavedAs(null);
            setGeneral(null);
            setOpen(true);
          }}
        >
          {savedMessages.saveToContacts}
        </button>
      )}
      {savedAs && !open && (
        <p role="status" className="saved-note">
          {savedMessages.saved(savedAs)}
        </p>
      )}
      {general && (
        <p role="alert" className="field-error">
          {general}
        </p>
      )}
    </div>
  );
}
