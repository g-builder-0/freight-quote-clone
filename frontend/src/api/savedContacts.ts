import { client } from "./client";
import type { components } from "./schema";
import type { Read } from "./useLoaded";

export type SavedContact = components["schemas"]["SavedContact"];

// What the shipper types: the label and the three fields of a contact, as typed.
export type SavedContactValues = { label: string; name: string; phone: string; email: string };

export async function readSavedContacts(): Promise<Read<SavedContact[]>> {
  try {
    const { data } = await client.GET("/api/saved-contacts/");
    return data !== undefined ? { kind: "ok", data } : { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}

export type SaveResult =
  | { kind: "ok"; contact: SavedContact }
  | { kind: "invalid"; body: unknown } // the API answered 400; body is its error object
  | { kind: "failed" }; // anything else: network, 404, 500

// Each call that succeeds changes the address book, so a caller must never call twice for one
// click.
export async function createSavedContact(values: SavedContactValues): Promise<SaveResult> {
  try {
    const { data, error, response } = await client.POST("/api/saved-contacts/", { body: values });
    if (data) return { kind: "ok", contact: data };
    return response.status === 400 ? { kind: "invalid", body: error } : { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}

export async function updateSavedContact(id: number, values: SavedContactValues): Promise<SaveResult> {
  try {
    const { data, error, response } = await client.PUT("/api/saved-contacts/{id}/", {
      params: { path: { id } },
      body: values,
    });
    if (data) return { kind: "ok", contact: data };
    return response.status === 400 ? { kind: "invalid", body: error } : { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}

// "gone" covers both a delete that worked (204) and an entry that was already gone (404): either
// way the entry is not there any more.
export async function deleteSavedContact(id: number): Promise<"gone" | "failed"> {
  try {
    const { response } = await client.DELETE("/api/saved-contacts/{id}/", {
      params: { path: { id } },
    });
    return response.ok || response.status === 404 ? "gone" : "failed";
  } catch {
    return "failed";
  }
}

export type SavedContactErrors = {
  label?: string;
  name?: string;
  phone?: string;
  email?: string;
  general?: string; // a problem with no field to put it beside
};

function firstText(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (Array.isArray(value) && typeof value[0] === "string") return value[0];
  return null;
}

// The body of a 400: the API's message for each field, shown as written.
export function mapSavedContactErrors(body: unknown): SavedContactErrors {
  const out: SavedContactErrors = {};
  if (!body || typeof body !== "object") return out;
  for (const [key, value] of Object.entries(body as Record<string, unknown>)) {
    const text = firstText(value);
    if (!text) continue;
    if (key === "label" || key === "name" || key === "phone" || key === "email") out[key] = text;
    else out.general = text;
  }
  return out;
}

// The same order the API uses: by label ignoring case, then by id.
export function sortContacts(entries: SavedContact[]): SavedContact[] {
  return [...entries].sort((a, b) => {
    const x = a.label.toLowerCase();
    const y = b.label.toLowerCase();
    return x < y ? -1 : x > y ? 1 : a.id - b.id;
  });
}
