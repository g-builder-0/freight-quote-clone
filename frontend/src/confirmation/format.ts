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

// An instant on the shipper's own clock: "Mon Nov 30, 8:00 AM CST".
export function eventTime(instant: string): string {
  const when = new Date(instant);
  const day = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(when);
  const time = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(when);
  return `${day}, ${time}`;
}

const STATUS_LABELS: Record<string, string> = {
  booked: "Booked",
  picked_up: "Picked up",
  in_transit: "In transit",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

// The status as the shipper reads it; a status this screen does not know is shown as written.
export const statusLabel = (status: string): string => STATUS_LABELS[status] ?? status;
