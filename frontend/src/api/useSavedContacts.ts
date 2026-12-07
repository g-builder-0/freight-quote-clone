import { useCallback, useEffect, useState } from "react";
import { readSavedContacts, sortContacts, type SavedContact } from "./savedContacts";
import type { Loaded } from "./useLoaded";

// The shipper's saved contacts: read once when the screen opens (and again on `retry`). After a
// save, change or delete the screen updates the list it holds with `setEntries`, so nothing is
// read twice. Screens use this, never the client.
export function useSavedContacts(): {
  state: Loaded<SavedContact[]>;
  retry: () => void;
  setEntries: (update: (entries: SavedContact[]) => SavedContact[]) => void;
} {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<Loaded<SavedContact[]>>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    readSavedContacts().then((read) => {
      if (cancelled) return;
      setState(read.kind === "ok" ? { status: "ready", data: read.data } : { status: "error" });
    });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setState({ status: "loading" });
    setAttempt((n) => n + 1);
  }, []);

  const setEntries = useCallback((update: (entries: SavedContact[]) => SavedContact[]) => {
    setState((current) =>
      current.status === "ready" ? { status: "ready", data: sortContacts(update(current.data)) } : current,
    );
  }, []);

  return { state, retry, setEntries };
}
