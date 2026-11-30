import { useCallback, useEffect, useState } from "react";

// One read of something by its number: found, not found (404) or failed (anything else).
export type Read<T> = { kind: "ok"; data: T } | { kind: "notFound" } | { kind: "failed" };

export type Loaded<T> =
  | { status: "loading" }
  | { status: "error" }
  | { status: "notFound" }
  | { status: "ready"; data: T };

// Reads once when the number changes (and again on `retry`). `load` must not change between
// renders (pass a function defined at module level). Screens use this, never the client.
export function useLoaded<T>(
  id: number | null,
  load: (id: number) => Promise<Read<T>>,
): { state: Loaded<T>; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const key = `${id}:${attempt}`;
  const [done, setDone] = useState<{ key: string; read: Read<T> } | null>(null);

  useEffect(() => {
    if (id === null) return;
    let cancelled = false;
    load(id).then((read) => {
      if (!cancelled) setDone({ key, read });
    });
    return () => {
      cancelled = true;
    };
  }, [id, key, load]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  if (id === null) return { state: { status: "notFound" }, retry };
  if (done === null || done.key !== key) return { state: { status: "loading" }, retry };
  const read = done.read;
  if (read.kind === "ok") return { state: { status: "ready", data: read.data }, retry };
  return { state: { status: read.kind === "notFound" ? "notFound" : "error" }, retry };
}
