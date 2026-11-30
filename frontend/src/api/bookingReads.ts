import { client } from "./client";
import type { components } from "./schema";
import type { Read } from "./useLoaded";

export type Booking = components["schemas"]["Booking"];
export type BillOfLading = components["schemas"]["BillOfLading"];
export type Label = components["schemas"]["Label"];

async function read<T>(
  call: () => Promise<{ data?: T; response: Response }>,
): Promise<Read<T>> {
  try {
    const { data, response } = await call();
    if (data !== undefined) return { kind: "ok", data };
    return response.status === 404 ? { kind: "notFound" } : { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}

// Reads one booking. Also used by the confirmation to read it again after a 409.
export function readBooking(id: number): Promise<Read<Booking>> {
  return read(() => client.GET("/api/bookings/{id}/", { params: { path: { id } } }));
}

export function readBillOfLading(id: number): Promise<Read<BillOfLading>> {
  return read(() =>
    client.GET("/api/bookings/{id}/bill-of-lading/", { params: { path: { id } } }),
  );
}

export async function readLabels(id: number): Promise<Read<Label[]>> {
  const result = await read(() =>
    client.GET("/api/bookings/{id}/labels/", { params: { path: { id } } }),
  );
  return result.kind === "ok" ? { kind: "ok", data: result.data.labels } : result;
}
