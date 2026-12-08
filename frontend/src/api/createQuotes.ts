import { client } from "./client";
import type { components } from "./schema";
import type { FormValues } from "../form/types";

type QuoteRequest = components["schemas"]["QuoteRequest"];
type HandlingUnit = components["schemas"]["HandlingUnit"];

// The generated type lists the server-filled fields (id, created_at, density, suggested_class) as
// required in a request body, which they are not. This is the body without them; the one cast to
// the generated type is below.
type CreateBody = Omit<QuoteRequest, "id" | "created_at" | "handling_units"> & {
  handling_units: Omit<HandlingUnit, "id" | "density" | "suggested_class">[];
};

// The request body for the form's values. Unchecked options and an unchanged class are left out,
// so the body is the same shape as the known-good sample in quotes/tests/test_api.py.
export function buildCreateBody(values: FormValues): CreateBody {
  const body: CreateBody = {
    origin_street: values.origin.street.trim(),
    origin_city: values.origin.city.trim(),
    origin_state: values.origin.state,
    origin_postal_code: values.origin.postalCode.trim(),
    origin_location_type: values.origin.locationType as CreateBody["origin_location_type"],
    destination_street: values.destination.street.trim(),
    destination_city: values.destination.city.trim(),
    destination_state: values.destination.state,
    destination_postal_code: values.destination.postalCode.trim(),
    destination_location_type: values.destination
      .locationType as CreateBody["destination_location_type"],
    pickup_date: values.pickupDate,
    handling_units: values.items.map((item) => ({
      unit_type: item.unitType,
      quantity: Number(item.quantity),
      length_in: Number(item.length),
      width_in: Number(item.width),
      height_in: Number(item.height),
      weight_lb: Number(item.weight),
      commodity_description: item.description.trim(),
      ...(item.stackable ? { stackable: true } : {}),
      ...(item.freightClass
        ? { freight_class: item.freightClass as HandlingUnit["freight_class"] }
        : {}),
    })),
  };
  if (values.liftgate) body.liftgate_requested = true;
  if (values.appointment) body.appointment_requested = true;
  return body;
}

export type StepResult<T> =
  | { kind: "ok"; value: T }
  | { kind: "invalid"; body: unknown } // the API answered 400; body is its error object
  | { kind: "throttled"; seconds: number | null } // 429: too many requests (Slice 16)
  | { kind: "failed" }; // anything else: network, 404, 500, 503

// The whole seconds the API asks the caller to wait (its Retry-After header), or null when the
// header is missing or is anything but a whole number from 1.
export function retryAfterSeconds(response: Response): number | null {
  const value = response.headers.get("Retry-After");
  return value !== null && /^[1-9]\d*$/.test(value) ? Number(value) : null;
}

// Step 1 of "Get quotes": save the quote request.
export async function createQuoteRequest(values: FormValues): Promise<StepResult<number>> {
  try {
    const { data, error, response } = await client.POST("/api/quote-requests/", {
      body: buildCreateBody(values) as unknown as QuoteRequest,
    });
    if (data) return { kind: "ok", value: data.id };
    if (response.status === 400) return { kind: "invalid", body: error };
    if (response.status === 429) return { kind: "throttled", seconds: retryAfterSeconds(response) };
    return { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}

// Step 2: create one quote per carrier for the saved request. Each call makes a new set, so the
// caller must never call this twice for one click.
export async function createQuotes(requestId: number): Promise<StepResult<null>> {
  try {
    const { data, error, response } = await client.POST("/api/quote-requests/{id}/quotes/", {
      params: { path: { id: requestId } },
    });
    if (data) return { kind: "ok", value: null };
    if (response.status === 400) return { kind: "invalid", body: error };
    if (response.status === 429) return { kind: "throttled", seconds: retryAfterSeconds(response) };
    return { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}
