import { initials, logoColor } from "./badges";

// A circle with the carrier's initials. Decoration: the name is always written beside it.
export default function CarrierLogo({ name }: { name: string }) {
  const letters = initials(name);
  if (!letters) return null;
  return (
    <span className="carrier-logo" aria-hidden="true" style={{ background: logoColor(name) }}>
      {letters}
    </span>
  );
}
