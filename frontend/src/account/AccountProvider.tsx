import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  createAccountCall,
  readAccount,
  signInCall,
  signOutCall,
  type SignInResult,
} from "../api/accountCalls";
import { onSignedOut } from "../api/client";
import { clearContactSource } from "../booking/contactSource";
import { clearDraft } from "../form/draft";
import { AccountContext, type Account, type AccountState } from "./AccountContext";

// Knows who is signed in. Asks once when the app opens (and again on `retry`), and hears from
// the API client when a request answers "sign in" in the middle of a session.
export default function AccountProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AccountState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    readAccount().then((read) => {
      if (cancelled) return;
      if (read.kind === "signedIn") setState({ status: "signedIn", email: read.email });
      else if (read.kind === "signedOut") setState({ status: "signedOut", byChoice: false });
      else setState({ status: "error" });
    });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  useEffect(() => onSignedOut(() => setState({ status: "signedOut", byChoice: false })), []);

  const afterSignIn = useCallback((result: SignInResult) => {
    if (result.kind === "ok") setState({ status: "signedIn", email: result.email });
    return result;
  }, []);

  const account = useMemo<Account>(
    () => ({
      state,
      signIn: async (email, password) => afterSignIn(await signInCall(email, password)),
      createAccount: async (email, password) =>
        afterSignIn(await createAccountCall(email, password)),
      signOut: async () => {
        const done = await signOutCall();
        if (done) {
          // Leaving on purpose: the next person on this computer must not see what was typed.
          if (state.status === "signedIn") {
            clearDraft(state.email);
            clearContactSource(state.email);
          }
          setState({ status: "signedOut", byChoice: true });
        }
        return done;
      },
      retry: () => {
        setState({ status: "loading" });
        setAttempt((n) => n + 1);
      },
    }),
    [state, afterSignIn],
  );

  return <AccountContext.Provider value={account}>{children}</AccountContext.Provider>;
}
