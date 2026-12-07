import { useCallback, useEffect, useState } from "react";
import { client } from "./client";
import type { components } from "./schema";

export type Shipment = components["schemas"]["BookingSummary"];
export type ShipmentsPage = components["schemas"]["PaginatedBookingSummaryList"];

// The five statuses the API's `?status=` filter accepts, in the order the filter lists them.
export const STATUSES = ["booked", "picked_up", "in_transit", "delivered", "cancelled"] as const;
export type Status = (typeof STATUSES)[number];

export const isStatus = (value: string | null): value is Status =>
  value !== null && (STATUSES as readonly string[]).includes(value);

// What the shipper has asked for (Slice 14). "" means "not asked": no words, no start, no end.
// The days are real days written YYYY-MM-DD; whoever builds a filter has checked them.
export type ShipmentFilters = {
  status: Status | null;
  search: string;
  pickupFrom: string;
  pickupTo: string;
};

export const NO_FILTERS: ShipmentFilters = { status: null, search: "", pickupFrom: "", pickupTo: "" };

export const hasFilters = (filters: ShipmentFilters): boolean =>
  filters.status !== null ||
  filters.search !== "" ||
  filters.pickupFrom !== "" ||
  filters.pickupTo !== "";

// A real day written YYYY-MM-DD ("2026-02-30" and "2026-1-5" are not).
export function isRealDay(value: string): boolean {
  const parts = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(value);
  if (!parts) return false;
  const [year, month, day] = [Number(parts[1]), Number(parts[2]), Number(parts[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

// The API's 400 messages, for the three fields the shipper types into.
export type ShipmentErrors = { search?: string; pickup_from?: string; pickup_to?: string };

export type ShipmentsRead =
  | { kind: "ok"; data: ShipmentsPage }
  | { kind: "notFound" }
  | { kind: "invalid"; errors: ShipmentErrors } // 400 with a message the page can place
  | { kind: "failed" };

export type ShipmentsState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "notFound" }
  | { status: "invalid"; errors: ShipmentErrors }
  | { status: "ready"; data: ShipmentsPage };

function firstText(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (Array.isArray(value) && typeof value[0] === "string") return value[0];
  return null;
}

// The messages for the fields that can be wrong; anything else (a status, no field) is not placed.
export function shipmentErrors(body: unknown): ShipmentErrors {
  const errors: ShipmentErrors = {};
  if (!body || typeof body !== "object") return errors;
  const object = body as Record<string, unknown>;
  for (const field of ["search", "pickup_from", "pickup_to"] as const) {
    const text = firstText(object[field]);
    if (text) errors[field] = text;
  }
  return errors;
}

// Reads one page of the shipper's bookings. Page 1 and "nothing asked" are the API's defaults, so
// they are left out of the request. The order here is the order of the address.
export async function readShipments(
  page: number,
  filters: ShipmentFilters,
): Promise<ShipmentsRead> {
  try {
    const { data, error, response } = await client.GET("/api/bookings/", {
      params: {
        query: {
          ...(filters.status ? { status: filters.status } : {}),
          ...(filters.search ? { search: filters.search } : {}),
          ...(filters.pickupFrom ? { pickup_from: filters.pickupFrom } : {}),
          ...(filters.pickupTo ? { pickup_to: filters.pickupTo } : {}),
          ...(page > 1 ? { page } : {}),
        },
      },
    });
    if (data !== undefined) return { kind: "ok", data };
    if (response.status === 404) return { kind: "notFound" };
    if (response.status === 400) {
      const errors = shipmentErrors(error);
      if (Object.keys(errors).length > 0) return { kind: "invalid", errors };
    }
    return { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}

// Reads the page again whenever the page number or a filter changes (and on `retry`). Screens use
// this, never the client.
export function useShipments(
  page: number,
  filters: ShipmentFilters,
): { state: ShipmentsState; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const { status, search, pickupFrom, pickupTo } = filters;
  const key = JSON.stringify([page, status, search, pickupFrom, pickupTo, attempt]);
  const [done, setDone] = useState<{ key: string; read: ShipmentsRead } | null>(null);

  useEffect(() => {
    let cancelled = false;
    readShipments(page, { status, search, pickupFrom, pickupTo }).then((read) => {
      if (!cancelled) setDone({ key, read });
    });
    return () => {
      cancelled = true;
    };
  }, [page, status, search, pickupFrom, pickupTo, key]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  if (done === null || done.key !== key) return { state: { status: "loading" }, retry };
  const read = done.read;
  if (read.kind === "ok") return { state: { status: "ready", data: read.data }, retry };
  if (read.kind === "invalid") return { state: { status: "invalid", errors: read.errors }, retry };
  return { state: { status: read.kind === "notFound" ? "notFound" : "error" }, retry };
}
