import { UNIT_TYPES } from "../form/types";

const ACCESSORIALS: Record<string, string> = { liftgate: "Liftgate", appointment: "Appointment" };

export function accessorialName(value: string): string {
  return ACCESSORIALS[value] ?? value;
}

// "pallet" -> "Pallet"; a type the screen does not know is shown as the API wrote it.
export function unitTypeName(value: string): string {
  return UNIT_TYPES.find((u) => u.value === value)?.label ?? value;
}

export const pounds = (n: number) => `${n.toLocaleString("en-US")} lb`;

export const sizeInches = (l: number, w: number, h: number) => `${l} × ${w} × ${h} in`;

export const cityLine = (city: string, state: string, postal?: string) =>
  postal ? `${city}, ${state} ${postal}` : `${city}, ${state}`;

// The carrier of a booking is an open object in the API's description; its name is a string.
export function carrierNameOf(carrier: { [key: string]: unknown } | undefined): string {
  const name = carrier?.name;
  return typeof name === "string" ? name : "";
}
