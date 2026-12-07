import { useRef, useState, type FormEvent } from "react";
import {
  mapSavedContactErrors,
  type SaveResult,
  type SavedContactErrors,
  type SavedContactValues,
} from "../api/savedContacts";
import { TextField } from "../components/Fields";
import { savedMessages } from "./messages";

// The four fields of a saved contact, on the My contacts page (add and edit). The API judges
// every field, so nothing is checked here; its messages show beside the fields.
export default function ContactForm({
  title,
  initial,
  onSubmit,
  onCancel,
}: {
  title: string;
  initial: SavedContactValues;
  onSubmit: (values: SavedContactValues) => Promise<SaveResult>;
  onCancel: () => void;
}) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<SavedContactErrors>({});
  const [sending, setSending] = useState(false);
  const busy = useRef(false);

  function set(field: keyof SavedContactValues, value: string) {
    setValues((v) => ({ ...v, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy.current) return;
    busy.current = true;
    setSending(true);
    setErrors({});
    const result = await onSubmit(values);
    busy.current = false;
    setSending(false);
    // On success the page closes this form, so there is nothing more to do here.
    if (result.kind === "invalid") {
      const mapped = mapSavedContactErrors(result.body);
      const any = mapped.label || mapped.name || mapped.phone || mapped.email || mapped.general;
      setErrors(any ? mapped : { general: savedMessages.saveFailed });
    } else if (result.kind === "failed") {
      setErrors({ general: savedMessages.saveFailed });
    }
  }

  return (
    <form className="form contact-form" aria-label={title} noValidate onSubmit={submit}>
      <TextField
        label="Label"
        value={values.label}
        error={errors.label}
        onChange={(v) => set("label", v)}
      />
      <TextField label="Name" value={values.name} error={errors.name} onChange={(v) => set("name", v)} />
      <TextField
        label="Phone"
        type="tel"
        value={values.phone}
        error={errors.phone}
        onChange={(v) => set("phone", v)}
      />
      <TextField
        label="Email"
        type="email"
        value={values.email}
        error={errors.email}
        onChange={(v) => set("email", v)}
      />
      {errors.general && (
        <p role="alert" className="field-error">
          {errors.general}
        </p>
      )}
      <div className="actions">
        <button type="submit" disabled={sending}>
          {savedMessages.save}
        </button>
        <button type="button" className="secondary" onClick={onCancel}>
          {savedMessages.cancel}
        </button>
      </div>
    </form>
  );
}
