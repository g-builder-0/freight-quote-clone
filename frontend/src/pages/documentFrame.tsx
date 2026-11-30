import type { ReactNode } from "react";
import { Link } from "react-router";
import { confirmationMessages } from "../confirmation/messages";

// What the two print pages show before the document is there: loading, a failed read with
// "Try again", or an unknown booking. They sit outside the form route, so "Start a new quote" is
// a plain link to a fresh form.
export function DocumentProblem({
  kind,
  failedText,
  retry,
}: {
  kind: "error" | "notFound";
  failedText: string;
  retry: () => void;
}) {
  return (
    <section className="panel">
      {kind === "error" ? (
        <>
          <p>{failedText}</p>
          <button type="button" onClick={retry}>
            Try again
          </button>
        </>
      ) : (
        <>
          <p>{confirmationMessages.notFound}</p>
          <Link className="button" to="/">
            Start a new quote
          </Link>
        </>
      )}
    </section>
  );
}

// The page size a printed document asks for, set while the page is open (the labels need 4 by 6
// inches, the bill of lading a letter page).
export function PageSize({ size, margin }: { size: string; margin: string }) {
  return <style>{`@page { size: ${size}; margin: ${margin}; }`}</style>;
}

// The bar above a document (not printed): back to the booking, and Print.
export function DocumentBar({ id, children }: { id: number; children?: ReactNode }) {
  return (
    <div className="document-bar no-print">
      <Link className="button secondary" to={`/bookings/${id}`}>
        Back to booking
      </Link>
      <button type="button" onClick={() => window.print()}>
        Print
      </button>
      {children}
    </div>
  );
}
