import type { Limits } from "../api/useLimits";
import type { BookingValues } from "./types";

// Problems are keyed "shipper.name", "receiver.phone", "instructions" and so on.
export type BookingProblems = Record<string, string>;

export const bookingMessages = {
  name: "Enter a name.",
  phone: "Enter a phone number.",
  email: "Enter an email address.",
  bookFailed: "We could not book this quote. Please try again.",
  quoteLoadFailed: "We could not load your quote. Please try again.",
  quoteNotFound: "We could not find this quote.",
  loading: "Loading your quote…",
};

export function instructionsTooLong(max: number): string {
  return `Special instructions can be at most ${max} characters.`;
}

// The screen only checks that each field is filled in and that the instructions fit the limit.
// The API judges the phone and email format and the length of a name (its messages are shown
// under the field), so those rules live in one place.
export function validateBooking(values: BookingValues, limits: Limits): BookingProblems {
  const problems: BookingProblems = {};
  for (const side of ["shipper", "receiver"] as const) {
    for (const field of ["name", "phone", "email"] as const) {
      if (!values[side][field].trim()) problems[`${side}.${field}`] = bookingMessages[field];
    }
  }
  const max = limits.text.special_instructions_max;
  if (values.instructions.trim().length > max) problems.instructions = instructionsTooLong(max);
  return problems;
}
