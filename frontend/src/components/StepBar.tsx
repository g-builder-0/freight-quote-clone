import { useLocation } from "react-router";
import { STEPS, stepIndex } from "./steps";

// Where the shipper is on the way from first question to booked shipment. Not links: going back
// could lose what was typed, so this only shows the position.
export default function StepBar() {
  const current = stepIndex(useLocation().pathname.replace(/(.)\/$/, "$1"));
  if (current === null) return null;
  return (
    <nav aria-label="Progress" className="step-bar">
      <ol>
        {STEPS.map((label, index) => (
          <li
            key={label}
            className={index < current ? "done" : index === current ? "current" : undefined}
            aria-current={index === current ? "step" : undefined}
          >
            <span className="step-mark" aria-hidden="true">
              {index < current ? "✓" : index + 1}
            </span>
            <span className="step-label">{label}</span>
            {index < current && <span className="sr-only"> (done)</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
