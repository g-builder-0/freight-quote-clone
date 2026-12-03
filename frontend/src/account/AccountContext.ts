import { createContext } from "react";
import type { SignInResult } from "../api/accountCalls";

export type AccountState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "signedOut"; byChoice: boolean } // byChoice: the shipper pressed Sign out
  | { status: "signedIn"; email: string };

export type Account = {
  state: AccountState;
  signIn: (email: string, password: string) => Promise<SignInResult>;
  createAccount: (email: string, password: string) => Promise<SignInResult>;
  signOut: () => Promise<boolean>;
  retry: () => void;
};

export const AccountContext = createContext<Account | null>(null);
