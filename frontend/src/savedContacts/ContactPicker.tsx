import type { SavedContact } from "../api/savedContacts";
import { SelectField } from "../components/Fields";
import { savedMessages } from "./messages";

// A choice list of the shipper's saved contacts. Choosing one hands it to `onPick`; the list then
// goes back to its prompt, so the same entry can be chosen again.
export default function ContactPicker({
  entries,
  onPick,
}: {
  entries: SavedContact[];
  onPick: (entry: SavedContact) => void;
}) {
  return (
    <SelectField
      label={savedMessages.pickerLabel}
      value=""
      onChange={(value) => {
        const entry = entries.find((e) => String(e.id) === value);
        if (entry) onPick(entry);
      }}
    >
      <option value="">{savedMessages.pickerPrompt}</option>
      {entries.map((entry) => (
        <option key={entry.id} value={String(entry.id)}>
          {entry.label}
        </option>
      ))}
    </SelectField>
  );
}
