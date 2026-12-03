import { useId, type ReactNode } from "react";

type Common = {
  label: string;
  error?: string;
  onBlur?: () => void;
  suffix?: string;
  help?: ReactNode;
};

export function TextField({
  label,
  value,
  onChange,
  onBlur,
  error,
  suffix,
  help,
  type = "text",
  inputMode,
}: Common & {
  value: string;
  onChange: (value: string) => void;
  type?: "text" | "date" | "tel" | "email" | "password";
  inputMode?: "numeric";
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <span className="control">
        <input
          id={id}
          type={type}
          inputMode={inputMode}
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
        />
        {suffix && <span className="suffix">{suffix}</span>}
        {help}
      </span>
      {error && (
        <p id={`${id}-error`} className="field-error">
          {error}
        </p>
      )}
    </div>
  );
}

export function SelectField({
  label,
  value,
  onChange,
  onBlur,
  error,
  help,
  children,
}: Common & { value: string; onChange: (value: string) => void; children: ReactNode }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <span className="control">
        <select
          id={id}
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
        >
          {children}
        </select>
        {help}
      </span>
      {error && (
        <p id={`${id}-error`} className="field-error">
          {error}
        </p>
      )}
    </div>
  );
}

export function CheckField({
  label,
  checked,
  onChange,
  help,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  help?: ReactNode;
}) {
  const id = useId();
  return (
    <div className="field check">
      <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <label htmlFor={id}>{label}</label>
      {help}
    </div>
  );
}

export function TextAreaField({
  label,
  value,
  onChange,
  error,
  note,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  note?: string; // small text under the box, such as a character counter
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <textarea
        id={id}
        rows={3}
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {note && <p className="hint">{note}</p>}
      {error && (
        <p id={`${id}-error`} className="field-error">
          {error}
        </p>
      )}
    </div>
  );
}
