import { Navigate, Outlet, useLocation } from "react-router";
import Skeleton from "../components/Skeleton";
import { accountMessages } from "./messages";
import { useAccount } from "./useAccount";

// Everything inside needs a signed-in shipper. Signed out sends them to the sign-in screen and
// remembers the page they asked for (but not after they chose to sign out).
export default function RequireAccount() {
  const { state, retry } = useAccount();
  const location = useLocation();

  if (state.status === "loading") {
    return <Skeleton message={accountMessages.checking} variant="panel" />;
  }
  if (state.status === "error") {
    return (
      <section className="panel">
        <p>{accountMessages.checkFailed}</p>
        <button type="button" onClick={retry}>
          Try again
        </button>
      </section>
    );
  }
  if (state.status === "signedOut") {
    const from = location.pathname + location.search;
    return <Navigate to="/sign-in" replace state={state.byChoice ? undefined : { from }} />;
  }
  return <Outlet />;
}
