import type { components } from "../api/schema";
import { emptyAddress, emptyItem, type Address, type FormValues, type Item } from "./types";

type SavedRequest = components["schemas"]["QuoteRequest"];

// The reverse of buildCreateBody (api/createQuotes.ts): a saved request turned back into the
// form's values. The class is filled only when the shipper chose one; the saved request leaves it
// blank when the suggested class was used.
export function formFromRequest(request: SavedRequest): FormValues {
  const address = (prefix: "origin" | "destination"): Address => ({
    ...emptyAddress(),
    street: request[`${prefix}_street`],
    city: request[`${prefix}_city`],
    state: request[`${prefix}_state`],
    postalCode: request[`${prefix}_postal_code`],
    locationType: request[`${prefix}_location_type`],
  });
  const items: Item[] = request.handling_units.map((unit, index) => ({
    ...emptyItem(index + 1),
    unitType: unit.unit_type,
    quantity: String(unit.quantity),
    weight: String(unit.weight_lb),
    length: String(unit.length_in),
    width: String(unit.width_in),
    height: String(unit.height_in),
    description: unit.commodity_description,
    freightClass: unit.freight_class ?? "",
    stackable: unit.stackable ?? false,
  }));
  return {
    origin: address("origin"),
    destination: address("destination"),
    pickupDate: request.pickup_date,
    liftgate: request.liftgate_requested ?? false,
    appointment: request.appointment_requested ?? false,
    items,
  };
}
