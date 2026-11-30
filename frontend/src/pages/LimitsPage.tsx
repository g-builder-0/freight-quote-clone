import { useLimits } from "../api/useLimits";

export default function LimitsPage() {
  const state = useLimits();

  return (
    <section className="panel">
      <h1>Shipment limits</h1>
      {state.status === "loading" && <p>Loading…</p>}
      {state.status === "error" && (
        <p>We could not load the limits. Please try again.</p>
      )}
      {state.status === "ready" && (
        <ul className="rows">
          <li>
            Weight: {state.limits.unit.weight_lb.min} to {state.limits.unit.weight_lb.max} lb
          </li>
          <li>
            Length: {state.limits.unit.length_in.min} to {state.limits.unit.length_in.max} in
          </li>
          <li>
            Width: {state.limits.unit.width_in.min} to {state.limits.unit.width_in.max} in
          </li>
          <li>
            Height: {state.limits.unit.height_in.min} to {state.limits.unit.height_in.max} in
          </li>
        </ul>
      )}
    </section>
  );
}
