import { useCallback, useEffect, useState } from "react";
import { client } from "./client";
import type { components } from "./schema";
import type { Loaded, Read } from "./useLoaded";

export type Shipment = components["schemas"]["BookingSummary"];
export type ShipmentsPage = components["schemas"]["PaginatedBookingSummaryList"];

// The five statuses the API's `?status=` filter accepts, in the order the filter lists them.
export const STATUSES = ["booked", "picked_up", "in_transit", "delivered", "cancelled"] as const;
export type Status = (typeof STATUSES)[number];

export const isStatus = (value: string | null): value is Status =>
  value !== null && (STATUSES as readonly string[]).includes(value);

// Reads one page of the shipper's bookings. Page 1 and "all statuses" are the API's defaults, so
// they are left out of the request.
export async function readShipments(
  page: number,
  status: Status | null,
): Promise<Read<ShipmentsPage>> {
  try {
    const { data, response } = await client.GET("/api/bookings/", {
      params: { query: { ...(page > 1 ? { page } : {}), ...(status ? { status } : {}) } },
    });
    if (data !== undefined) return { kind: "ok", data };
    return response.status === 404 ? { kind: "notFound" } : { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}

// Reads the page again whenever the page number or status changes (and on `retry`). Screens use
// this, never the client.
export function useShipments(
  page: number,
  status: Status | null,
): { state: Loaded<ShipmentsPage>; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const key = `${page}:${status ?? ""}:${attempt}`;
  const [done, setDone] = useState<{ key: string; read: Read<ShipmentsPage> } | null>(null);

  useEffect(() => {
    let cancelled = false;
    readShipments(page, status).then((read) => {
      if (!cancelled) setDone({ key, read });
    });
    return () => {
      cancelled = true;
    };
  }, [page, status, key]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  if (done === null || done.key !== key) return { state: { status: "loading" }, retry };
  const read = done.read;
  if (read.kind === "ok") return { state: { status: "ready", data: read.data }, retry };
  return { state: { status: read.kind === "notFound" ? "notFound" : "error" }, retry };
}
