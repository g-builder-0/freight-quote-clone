// All the plain-words messages of the quote form, and the mapping from API 400 bodies.
// Limits (weight, size) come from GET /api/limits/ and are passed in, never written here.
import type { Limits } from "../api/useLimits";
import type { FormValues } from "./types";

export const requiredMessages = {
  street: "Enter a street address.",
  city: "Enter a city.",
  state: "Choose a state.",
  locationType: "Choose what kind of place this is.",
  pickupDate: "Choose a pickup date.",
  quantity: "Enter how many of this item you are shipping, as a whole number above zero.",
  description: "Describe what you are shipping.",
};

export const zipMessages = {
  missing: "Enter a ZIP code.",
  shape: "Enter a 5-digit ZIP code, like 75002 or 75002-1234.",
};

const NAMES = { weight: "weight", length: "length", width: "width", height: "height" } as const;
const UNITS = { weight: "lb", length: "in", width: "in", height: "in" } as const;

export function dimensionMessage(
  field: keyof typeof NAMES,
  min: number,
  max: number,
  kind: "missing" | "whole" | "range",
): string {
  const range = `from ${min} to ${max} ${UNITS[field]}`;
  if (kind === "whole") return `Enter a whole number for the ${NAMES[field]}, ${range}.`;
  return `Enter a ${NAMES[field]} ${range}.`;
}

export const generalMessages = {
  draftKept: "We kept the details you were typing.",
  draftCheck: "Check the details on this page, then press Next.",
  startOver: "Start over",
  lostDetails: "Your details were lost when the page reloaded. Please fill in the form again.",
  createFailed: "We could not send your request right now. Please try again.",
  quotesFailed: "We could not get your quotes right now. Please try again.",
  classPreviewFailed: "We could not suggest a class right now. You can still choose one yourself.",
  pricePreviewFailed:
    "We could not work out an estimate right now. You can still request your quotes.",
  pageFailed: "We could not load the page. Please try again.",
};

// Slice 16: shown when "Get quotes" is limited. The seconds come from the API's Retry-After
// header; without a usable number the page says to try in a moment.
export function tooFastMessage(seconds: number | null): string {
  const wait = seconds === null ? "a moment" : `${seconds} ${seconds === 1 ? "second" : "seconds"}`;
  return `You are sending requests too fast. Try again in ${wait}.`;
}

const SIZE_API_FIELDS: Record<string, keyof typeof NAMES> = {
  weight_lb: "weight",
  length_in: "length",
  width_in: "width",
  height_in: "height",
};

// One API message for one field -> plain words. Anything we have no friendly version for is
// shown as the API wrote it.
function friendly(field: string, message: string, limits: Limits): string {
  const lower = message.toLowerCase();
  if (field === "pickup_date") {
    if (lower.includes("after today")) return "Choose a pickup date after today.";
    if (lower.includes("business day")) return "Choose a weekday (Monday to Friday) for pickup.";
  }
  if (field.endsWith("postal_code") && lower.includes("5-digit")) return zipMessages.shape;
  if (field.endsWith("_state")) return requiredMessages.state;
  const size = SIZE_API_FIELDS[field];
  if (size) {
    const range = limits.unit[field as "weight_lb" | "length_in" | "width_in" | "height_in"];
    if (lower.includes("less than or equal") || lower.includes("greater than or equal")) {
      return dimensionMessage(size, range.min, range.max, "range");
    }
    if (lower.includes("whole number") || lower.includes("valid integer")) {
      return dimensionMessage(size, range.min, range.max, "whole");
    }
  }
  if (field === "quantity") return requiredMessages.quantity;
  return message;
}

const PAGE1_FIELD = /^(origin|destination)_(street|city|state|postal_code|location_type)$/;
const PAGE1_KEY: Record<string, string> = {
  street: "street",
  city: "city",
  state: "state",
  postal_code: "postalCode",
  location_type: "locationType",
};
const ITEM_KEY: Record<string, string> = {
  quantity: "quantity",
  weight_lb: "weight",
  length_in: "length",
  width_in: "width",
  height_in: "height",
  commodity_description: "description",
};

function firstText(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (Array.isArray(value) && typeof value[0] === "string") return value[0];
  return null;
}

export type MappedErrors = {
  problems: Record<string, string>;
  onPage1: boolean; // true when any problem belongs to a page 1 field
  general: string | null; // a problem with no field to put it beside
};

// Turns the body of a 400 into problems keyed like the form's own validation.
export function mapApiErrors(body: unknown, values: FormValues, limits: Limits): MappedErrors {
  const out: MappedErrors = { problems: {}, onPage1: false, general: null };
  if (!body || typeof body !== "object") return out;
  for (const [field, value] of Object.entries(body as Record<string, unknown>)) {
    const pageMatch = PAGE1_FIELD.exec(field);
    if (pageMatch) {
      const text = firstText(value);
      if (text) {
        out.problems[`${pageMatch[1]}.${PAGE1_KEY[pageMatch[2]]}`] = friendly(field, text, limits);
        out.onPage1 = true;
      }
    } else if (field === "pickup_date") {
      const text = firstText(value);
      if (text) {
        out.problems.pickupDate = friendly(field, text, limits);
        out.onPage1 = true;
      }
    } else if (field === "handling_units" && Array.isArray(value)) {
      value.forEach((unitErrors, index) => {
        const item = values.items[index];
        if (!item || !unitErrors || typeof unitErrors !== "object") return;
        for (const [unitField, unitValue] of Object.entries(unitErrors as Record<string, unknown>)) {
          const text = firstText(unitValue);
          const key = ITEM_KEY[unitField];
          if (text && key) out.problems[`item.${item.key}.${key}`] = friendly(unitField, text, limits);
          else if (text) out.general = text;
        }
      });
    } else {
      const text = firstText(value);
      if (text) out.general = text;
    }
  }
  return out;
}
