import { useContext } from "react";
import { AccountContext, type Account } from "./AccountContext";

export function useAccount(): Account {
  const account = useContext(AccountContext);
  if (!account) throw new Error("useAccount needs an AccountProvider above it.");
  return account;
}
