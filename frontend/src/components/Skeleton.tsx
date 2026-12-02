// Grey placeholder shapes while a screen loads. The words stay for screen readers (and say the
// same thing the plain loading line did); the shapes are decoration.
export default function Skeleton({
  message,
  variant,
}: {
  message: string;
  variant: "cards" | "panel";
}) {
  return (
    <div role="status">
      <span className="sr-only">{message}</span>
      <div className="skeleton" aria-hidden="true">
        {variant === "cards" ? (
          <>
            <div className="skeleton-panel">
              <span className="skeleton-line wide" />
              <span className="skeleton-line" />
              <span className="skeleton-line" />
            </div>
            <div className="skeleton-grid">
              {[0, 1, 2].map((column) => (
                <div key={column}>
                  <span className="skeleton-head" />
                  <span className="skeleton-card" />
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="skeleton-panel">
            <span className="skeleton-line wide" />
            <span className="skeleton-line" />
            <span className="skeleton-line" />
            <span className="skeleton-line" />
            <span className="skeleton-block" />
          </div>
        )}
      </div>
    </div>
  );
}
