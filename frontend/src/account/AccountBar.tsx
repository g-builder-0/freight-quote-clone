import { useState } from "react";
import { Link } from "react-router";
import { accountMessages } from "./messages";
import { useAccount } from "./useAccount";

// In the site header: who is signed in, and the Sign out button. Nothing while signed out.
export default function AccountBar() {
  const { state, signOut } = useAccount();
  const [failed, setFailed] = useState(false);
  if (state.status !== "signedIn") return null;
  return (
    <div className="account-bar">
      {failed && (
        <span role="alert" className="account-bar-error">
          {accountMessages.signOutFailed}
        </span>
      )}
      <Link to="/shipments" className="account-link">
        My shipments
      </Link>
      <Link to="/contacts" className="account-link">
        My contacts
      </Link>
      <span>{state.email}</span>
      <button
        type="button"
        onClick={async () => {
          setFailed(false);
          if (!(await signOut())) setFailed(true);
        }}
      >
        Sign out
      </button>
    </div>
  );
}
