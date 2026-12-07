import { useState } from "react";
import {
  createSavedContact,
  deleteSavedContact,
  updateSavedContact,
  type SavedContact,
} from "../api/savedContacts";
import { useSavedContacts } from "../api/useSavedContacts";
import Skeleton from "../components/Skeleton";
import ContactForm from "../savedContacts/ContactForm";
import { savedMessages } from "../savedContacts/messages";

const NEW_CONTACT = { label: "", name: "", phone: "", email: "" };

// My contacts (Slice 15): the shipper's address book. The booking page chooses from it; here an
// entry is added, corrected or deleted. A booking keeps its own copy of a contact (D-052), so
// nothing done here changes a booking that was already made.
export default function ContactsPage() {
  const { state, retry, setEntries } = useSavedContacts();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [confirming, setConfirming] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);

  async function remove(entry: SavedContact) {
    if (deleting) return;
    setDeleting(true);
    setDeleteFailed(false);
    const result = await deleteSavedContact(entry.id);
    setDeleting(false);
    if (result === "gone") {
      setEntries((list) => list.filter((e) => e.id !== entry.id));
      setConfirming(null);
    } else {
      setDeleteFailed(true);
    }
  }

  return (
    <section className="panel saved-contacts">
      <div className="shipments-head">
        <h1>My contacts</h1>
        {state.status === "ready" && !adding && (
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setAdding(true);
            }}
          >
            {savedMessages.addContact}
          </button>
        )}
      </div>
      {state.status === "loading" && <Skeleton message={savedMessages.loading} variant="panel" />}
      {state.status === "error" && (
        <div>
          <p>{savedMessages.loadFailed}</p>
          <button type="button" onClick={retry}>
            Try again
          </button>
        </div>
      )}
      {state.status === "ready" && (
        <>
          {state.data.length === 0 && !adding && <p>{savedMessages.empty}</p>}
          <ul className="contact-list">
            {state.data.map((entry) => (
              <li key={entry.id} className="contact-item">
                {editing === entry.id ? (
                  <ContactForm
                    title={savedMessages.editTitle(entry.label)}
                    initial={{
                      label: entry.label,
                      name: entry.name,
                      phone: entry.phone,
                      email: entry.email,
                    }}
                    onSubmit={async (values) => {
                      const result = await updateSavedContact(entry.id, values);
                      if (result.kind === "ok") {
                        setEntries((list) =>
                          list.map((e) => (e.id === entry.id ? result.contact : e)),
                        );
                        setEditing(null);
                      }
                      return result;
                    }}
                    onCancel={() => setEditing(null)}
                  />
                ) : (
                  <>
                    <div className="contact-fields">
                      <strong>{entry.label}</strong>
                      <span>{entry.name}</span>
                      <span>{entry.phone}</span>
                      <span>{entry.email}</span>
                    </div>
                    {confirming === entry.id ? (
                      <div className="contact-confirm">
                        <p>{savedMessages.confirmDelete(entry.label)}</p>
                        {deleteFailed && (
                          <p role="alert" className="field-error">
                            {savedMessages.deleteFailed}
                          </p>
                        )}
                        <div className="actions">
                          <button type="button" disabled={deleting} onClick={() => void remove(entry)}>
                            {savedMessages.yesDelete}
                          </button>
                          <button
                            type="button"
                            className="secondary"
                            onClick={() => {
                              setConfirming(null);
                              setDeleteFailed(false);
                            }}
                          >
                            {savedMessages.cancel}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="actions">
                        <button
                          type="button"
                          className="secondary"
                          aria-label={savedMessages.edit(entry.label)}
                          onClick={() => {
                            setAdding(false);
                            setConfirming(null);
                            setEditing(entry.id);
                          }}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="secondary"
                          aria-label={savedMessages.delete(entry.label)}
                          onClick={() => {
                            setEditing(null);
                            setDeleteFailed(false);
                            setConfirming(entry.id);
                          }}
                        >
                          Delete
                        </button>
                      </div>
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>
          {adding && (
            <ContactForm
              title={savedMessages.addTitle}
              initial={NEW_CONTACT}
              onSubmit={async (values) => {
                const result = await createSavedContact(values);
                if (result.kind === "ok") {
                  setEntries((list) => [...list, result.contact]);
                  setAdding(false);
                }
                return result;
              }}
              onCancel={() => setAdding(false)}
            />
          )}
        </>
      )}
    </section>
  );
}
