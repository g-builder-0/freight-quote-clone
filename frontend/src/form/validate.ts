import type { Limits } from "../api/useLimits";
import { ZIP_PATTERN } from "./postal";
import { STATES } from "./states";
import type { FormValues, FreightClass, Item } from "./types";
import { LOCATION_TYPES } from "./types";
import { dimensionMessage, requiredMessages, zipMessages } from "./messages";

// A problem list: field key -> plain-words message. Keys: "origin.street", "pickupDate",
// "item.<key>.weight" and so on.
export type Problems = Record<string, string>;

export const SIZE_FIELDS = ["weight", "length", "width", "height"] as const;
export type SizeField = (typeof SIZE_FIELDS)[number];
const LIMIT_KEY = {
  weight: "weight_lb",
  length: "length_in",
  width: "width_in",
  height: "height_in",
} as const;

export function limitFor(limits: Limits, field: SizeField) {
  return limits.unit[LIMIT_KEY[field]];
}

function isWhole(text: string): boolean {
  return /^\d+$/.test(text.trim());
}

export function validatePage1(values: FormValues): Problems {
  const problems: Problems = {};
  for (const side of ["origin", "destination"] as const) {
    const a = values[side];
    if (!a.street.trim()) problems[`${side}.street`] = requiredMessages.street;
    if (!a.city.trim()) problems[`${side}.city`] = requiredMessages.city;
    if (!STATES.some((s) => s.code === a.state)) problems[`${side}.state`] = requiredMessages.state;
    if (!a.postalCode.trim()) problems[`${side}.postalCode`] = zipMessages.missing;
    else if (!ZIP_PATTERN.test(a.postalCode.trim())) problems[`${side}.postalCode`] = zipMessages.shape;
    if (!LOCATION_TYPES.some((t) => t.value === a.locationType)) {
      problems[`${side}.locationType`] = requiredMessages.locationType;
    }
  }
  if (!values.pickupDate) problems.pickupDate = requiredMessages.pickupDate;
  return problems;
}

export function validateItem(item: Item, limits: Limits): Problems {
  const problems: Problems = {};
  const prefix = `item.${item.key}`;
  if (!isWhole(item.quantity) || Number(item.quantity) < 1) {
    problems[`${prefix}.quantity`] = requiredMessages.quantity;
  }
  for (const field of SIZE_FIELDS) {
    const { min, max } = limitFor(limits, field);
    const text = item[field].trim();
    if (!text) problems[`${prefix}.${field}`] = dimensionMessage(field, min, max, "missing");
    else if (!isWhole(text)) problems[`${prefix}.${field}`] = dimensionMessage(field, min, max, "whole");
    else if (Number(text) < min || Number(text) > max) {
      problems[`${prefix}.${field}`] = dimensionMessage(field, min, max, "range");
    }
  }
  if (!item.description.trim()) problems[`${prefix}.description`] = requiredMessages.description;
  return problems;
}

export function validatePage2(values: FormValues, limits: Limits): Problems {
  return Object.assign({}, ...values.items.map((item) => validateItem(item, limits)));
}

// The four size fields as numbers, or null while any is missing or outside the limits.
export function sizeOf(item: Item, limits: Limits) {
  const out: Record<SizeField, number> = { weight: 0, length: 0, width: 0, height: 0 };
  for (const field of SIZE_FIELDS) {
    const text = item[field].trim();
    const { min, max } = limitFor(limits, field);
    if (!isWhole(text)) return null;
    const n = Number(text);
    if (n < min || n > max) return null;
    out[field] = n;
  }
  return out;
}

// The unit sent to the price preview, or null while its price inputs (quantity and the four size
// fields) are not all valid. The description does not change a price, so it is not needed here.
export function priceUnit(item: Item, limits: Limits) {
  const size = sizeOf(item, limits);
  if (!size || !isWhole(item.quantity) || Number(item.quantity) < 1) return null;
  return {
    quantity: Number(item.quantity),
    length_in: size.length,
    width_in: size.width,
    height_in: size.height,
    weight_lb: size.weight,
    ...(item.freightClass ? { freight_class: item.freightClass as FreightClass } : {}),
  };
}
