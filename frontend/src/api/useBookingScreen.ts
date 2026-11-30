import { useCallback, useEffect, useState } from "react";
import { client } from "./client";
import type { Quote, SavedRequest } from "./useQuotesScreen";

export type QuoteRead =
  | { kind: "ok"; quote: Quote }
  | { kind: "notFound" }
  | { kind: "failed" };

// Reads one quote. Also used by the screen to read it again after a 409.
export async function loadQuote(id: number): Promise<QuoteRead> {
  try {
    const { data, response } = await client.GET("/api/quotes/{id}/", {
      params: { path: { id } },
    });
    if (data) return { kind: "ok", quote: data };
    return response.status === 404 ? { kind: "notFound" } : { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}

export type BookingScreenState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "notFound" }
  | { status: "ready"; quote: Quote; request: SavedRequest };

type Result = Exclude<BookingScreenState, { status: "loading" }>;

export type RequestRead =
  | { kind: "ok"; request: SavedRequest }
  | { kind: "notFound" }
  | { kind: "failed" };

// Reads one saved quote request (nothing is created). Also used by the booking confirmation.
export async function loadRequest(id: number): Promise<RequestRead> {
  try {
    const { data, response } = await client.GET("/api/quote-requests/{id}/", {
      params: { path: { id } },
    });
    if (data) return { kind: "ok", request: data };
    return response.status === 404 ? { kind: "notFound" } : { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}

async function load(id: number): Promise<Result> {
  const read = await loadQuote(id);
  if (read.kind === "notFound") return { status: "notFound" };
  if (read.kind === "failed") return { status: "error" };
  // The request's number is only known from the quote, so this read follows the first.
  const request = await loadRequest(read.quote.quote_request);
  if (request.kind === "ok") return { status: "ready", quote: read.quote, request: request.request };
  return request.kind === "notFound" ? { status: "notFound" } : { status: "error" };
}

// Reads the quote and its request (nothing is created). Screens use this hook, never the client
// directly. `retry` reads both again.
export function useBookingScreen(id: number | null): {
  state: BookingScreenState;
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
