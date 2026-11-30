import { useCallback, useEffect, useState } from "react";
import { client } from "./client";
import type { components } from "./schema";

export type SavedRequest = components["schemas"]["QuoteRequest"];
export type Quote = components["schemas"]["Quote"];

export type QuotesScreenState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "notFound" }
  | { status: "empty"; request: SavedRequest }
  | { status: "ready"; request: SavedRequest; quotes: Quote[] };

type Result = Exclude<QuotesScreenState, { status: "loading" }>;

// The newest set: the API lists every set, newest first, and one set shares one created_at.
export function newestSet(quotes: Quote[]): Quote[] {
  if (quotes.length === 0) return [];
  return quotes.filter((q) => q.created_at === quotes[0].created_at);
}

async function load(id: number): Promise<Result> {
  try {
    const params = { params: { path: { id } } };
    const [request, quotes] = await Promise.all([
      client.GET("/api/quote-requests/{id}/", params),
      client.GET("/api/quote-requests/{id}/quotes/", params),
    ]);
    if (request.response.status === 404 || quotes.response.status === 404) {
      return { status: "notFound" };
    }
    if (!request.data || !quotes.data) return { status: "error" };
    const newest = newestSet(quotes.data.quotes);
    if (newest.length === 0) return { status: "empty", request: request.data };
    return { status: "ready", request: request.data, quotes: newest };
  } catch {
    return { status: "error" };
  }
}

// Reads the saved request and its quotes (two GET calls, nothing is created). Screens use this
// hook, never the client directly. `retry` reads both again.
export function useQuotesScreen(id: number | null): {
  state: QuotesScreenState;
  retry: () => void;
} {
  const [attempt, setAttempt] = useState(0);
  const key = `${id}:${attempt}`;
  const [done, setDone] = useState<{ key: string; result: Result } | null>(null);

  useEffect(() => {
    if (id === null) return;
    let cancelled = false;
    load(id).then((result) => {
      if (!cancelled) setDone({ key, result });
    });
    return () => {
      cancelled = true;
    };
  }, [id, key]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  if (id === null) return { state: { status: "notFound" }, retry };
  if (done === null || done.key !== key) return { state: { status: "loading" }, retry };
  return { state: done.result, retry };
}
