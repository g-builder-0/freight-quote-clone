// The words on the sign-in screens. The API's own messages (wrong password, password too common,
// email already taken) are shown as they come; these cover what the screen itself says.
export const accountMessages = {
  checking: "Checking your sign-in…",
  checkFailed: "We could not check your sign-in. Try again.",
  somethingWentWrong: "Something went wrong. Try again.",
  signOutFailed: "Could not sign out. Try again.",
  needEmail: "Enter your email address.",
  needPassword: "Enter your password.",
};

function firstText(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (Array.isArray(value) && typeof value[0] === "string") return value[0];
  return null;
}

export type AccountErrors = { email: string | null; password: string | null; general: string | null };

// The body of a 400: a message for each field, and `detail` (or anything else) as a general one.
export function mapAccountErrors(body: unknown): AccountErrors {
  const out: AccountErrors = { email: null, password: null, general: null };
  if (!body || typeof body !== "object") return out;
  for (const [key, value] of Object.entries(body as Record<string, unknown>)) {
    const text = firstText(value);
    if (!text) continue;
    if (key === "email") out.email = text;
    else if (key === "password") out.password = text;
    else out.general = text;
  }
  return out;
}

// Where to go after signing in: the page the shipper asked for, if it is a page of this site.
export function safeDestination(from: unknown): string {
  return typeof from === "string" && from.startsWith("/") && !from.startsWith("//") ? from : "/";
}
