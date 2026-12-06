import { validatePage1 } from "./validate";
import {
  FREIGHT_CLASSES,
  LOCATION_TYPES,
  UNIT_TYPES,
  emptyForm,
  type Address,
  type FormValues,
  type Item,
} from "./types";

// The quote form, kept in the shipper's own browser so that a reload, a closed tab or a lost
// connection does not lose what they typed (Slice 11). One draft per account; the account is part
// of the storage key, and Sign out removes it. Whatever is read back is treated as untrusted
// (D-030): it is checked field by field and thrown away if anything is wrong.

export type Draft = { values: FormValues; page1Done: boolean };

const VERSION = 1;
export const DRAFT_DAYS = 7;
const MAX_ITEMS = 50;
const MAX_TEXT = 500;
const DAY_MS = 24 * 60 * 60 * 1000;

export const draftKey = (email: string) => `fqc.draft.v${VERSION}.${email.trim().toLowerCase()}`;

// The form as it was before anything was typed (item keys are only for the screen).
export function isBlank(values: FormValues): boolean {
  return JSON.stringify(strip(values)) === JSON.stringify(strip(emptyForm()));
}

type StoredItem = Omit<Item, "key">;
type StoredValues = Omit<FormValues, "items"> & { items: StoredItem[] };

function strip(values: FormValues): StoredValues {
  return {
    ...values,
    items: values.items.map(({ key: _key, ...rest }) => rest),
  };
}

export function saveDraft(email: string, draft: Draft, now: Date): void {
  try {
    if (isBlank(draft.values)) {
      localStorage.removeItem(draftKey(email));
      return;
    }
    const body = {
      version: VERSION,
      savedAt: now.toISOString(),
      page1Done: draft.page1Done,
      values: strip(draft.values),
    };
    localStorage.setItem(draftKey(email), JSON.stringify(body));
  } catch {
    // Storage blocked or full: the form works as it did before, without a saved draft.
  }
}

export function clearDraft(email: string): void {
  try {
    localStorage.removeItem(draftKey(email));
  } catch {
    // Nothing to clear if storage cannot be used.
  }
}

export function loadDraft(email: string, now: Date): Draft | null {
  const key = draftKey(email);
  let text: string | null;
  try {
    text = localStorage.getItem(key);
  } catch {
    return null;
  }
  if (text === null) return null;
  const draft = read(text, now);
  if (draft === null) clearDraft(email);
  return draft;
}

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string =>
  typeof value === "string" && value.length <= MAX_TEXT;
const isOneOf = <T extends string>(value: unknown, allowed: readonly T[]): value is T =>
  typeof value === "string" && (allowed as readonly string[]).includes(value);

function readAddress(value: unknown): Address | null {
  if (!isObject(value)) return null;
  const { street, city, state, postalCode, locationType } = value;
  if (![street, city, state, postalCode].every(isText)) return null;
  if (!isOneOf(locationType, ["", ...LOCATION_TYPES.map((t) => t.value)])) return null;
  return {
    street: street as string,
    city: city as string,
    state: state as string,
    postalCode: postalCode as string,
    locationType,
  };
}

function readItem(value: unknown, key: number): Item | null {
  if (!isObject(value)) return null;
  const { unitType, quantity, weight, length, width, height, description, freightClass, stackable } =
    value;
  if (!isOneOf(unitType, UNIT_TYPES.map((t) => t.value))) return null;
  if (![quantity, weight, length, width, height, description].every(isText)) return null;
  if (!isOneOf(freightClass, ["", ...FREIGHT_CLASSES])) return null;
  if (typeof stackable !== "boolean") return null;
  return {
    key,
    unitType,
    quantity: quantity as string,
    weight: weight as string,
    length: length as string,
    width: width as string,
    height: height as string,
    description: description as string,
    freightClass,
    stackable,
  };
}

function read(text: string, now: Date): Draft | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(data) || data.version !== VERSION) return null;
  if (typeof data.savedAt !== "string" || typeof data.page1Done !== "boolean") return null;
  const savedAt = Date.parse(data.savedAt);
  if (Number.isNaN(savedAt) || savedAt > now.getTime()) return null;
  if (now.getTime() - savedAt > DRAFT_DAYS * DAY_MS) return null;
  const values = data.values;
  if (!isObject(values)) return null;
  const origin = readAddress(values.origin);
  const destination = readAddress(values.destination);
  const { pickupDate, liftgate, appointment, items } = values;
  if (!origin || !destination) return null;
  if (typeof pickupDate !== "string" || !/^(\d{4}-\d{2}-\d{2})?$/.test(pickupDate)) return null;
  if (typeof liftgate !== "boolean" || typeof appointment !== "boolean") return null;
  if (!Array.isArray(items) || items.length < 1 || items.length > MAX_ITEMS) return null;
  const read = items.map((item, index) => readItem(item, index + 1));
  if (read.some((item) => item === null)) return null;

  const past = pickupDate !== "" && pickupDate < today(now);
  const form: FormValues = {
    origin,
    destination,
    pickupDate: past ? "" : pickupDate,
    liftgate,
    appointment,
    items: read as Item[],
  };
  const stillValid = Object.keys(validatePage1(form)).length === 0;
  return { values: form, page1Done: data.page1Done && stillValid };
}

// Today's date where the shipper is, as the date field writes it (2026-12-05).
function today(now: Date): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}
