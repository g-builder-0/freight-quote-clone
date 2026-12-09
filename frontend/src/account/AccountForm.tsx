import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation } from "react-router";
import type { SignInResult } from "../api/accountCalls";
import { TextField } from "../components/Fields";
import {
  accountMessages,
  attemptsMessage,
  mapAccountErrors,
  safeDestination,
  type AccountErrors,
} from "./messages";
import { useAccount } from "./useAccount";

const NONE: AccountErrors = { email: null, password: null, general: null };

// The sign-in and the create-account screens share this form; only the words and the call differ.
export default function AccountForm({ mode }: { mode: "sign-in" | "create" }) {
  const { state, signIn, createAccount } = useAccount();
  const location = useLocation();
  const from = (location.state as { from?: unknown } | null)?.from;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<AccountErrors>(NONE);
  const [sending, setSending] = useState(false);
  const creating = mode === "create";

  // Already signed in (or just now signed in): go to the page the shipper asked for.
  if (state.status === "signedIn") return <Navigate to={safeDestination(from)} replace />;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending) return;
    const missing: AccountErrors = {
      email: email.trim() ? null : accountMessages.needEmail,
      password: password ? null : accountMessages.needPassword,
      general: null,
    };
    if (missing.email || missing.password) {
      setErrors(missing);
      return;
    }
    setErrors(NONE);
    setSending(true);
    const result: SignInResult = await (creating ? createAccount : signIn)(email.trim(), password);
    setSending(false);
    if (result.kind === "invalid") {
      const mapped = mapAccountErrors(result.body);
      setErrors(
        mapped.email || mapped.password || mapped.general
          ? mapped
          : { ...NONE, general: accountMessages.somethingWentWrong },
      );
    } else if (result.kind === "throttled") {
      // Typed values stay, the button stays usable, and nothing retries by itself.
      setErrors({ ...NONE, general: attemptsMessage(result.seconds) });
    } else if (result.kind === "failed") {
      setErrors({ ...NONE, general: accountMessages.somethingWentWrong });
    }
    // On success the account changes and the redirect above takes over.
  }

  return (
    <section className="panel account-panel">
      <h1>{creating ? "Create an account" : "Sign in"}</h1>
      <form onSubmit={submit} noValidate>
        <TextField label="Email" type="email" value={email} onChange={setEmail} error={errors.email ?? undefined} />
        <TextField
          label="Password"
          type="password"
          value={password}
          onChange={setPassword}
          error={errors.password ?? undefined}
        />
        {errors.general && (
          <p role="alert" className="notice error">
            {errors.general}
          </p>
        )}
        <button type="submit" disabled={sending}>
          {creating ? "Create account" : "Sign in"}
        </button>
      </form>
      <p className="account-switch">
        {creating ? (
          <>
            Already have an account?{" "}
            <Link to="/sign-in" state={from === undefined ? undefined : { from }}>
              Sign in
            </Link>
          </>
        ) : (
          <>
            New here?{" "}
            <Link to="/create-account" state={from === undefined ? undefined : { from }}>
              Create an account
            </Link>
          </>
        )}
      </p>
    </section>
  );
}
