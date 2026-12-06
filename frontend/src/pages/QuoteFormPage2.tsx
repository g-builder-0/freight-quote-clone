import { useNavigate } from "react-router";
import { CheckField, SelectField, TextField } from "../components/Fields";
import HelpPopup from "../components/HelpPopup";
import { useClassPreview } from "../api/useClassPreview";
import { usePricePreview, type PricePreviewInput } from "../api/usePricePreview";
import { generalMessages } from "../form/messages";
import { FREIGHT_CLASSES, UNIT_TYPES, type FormValues, type Item, type UnitType } from "../form/types";
import { priceUnit, sizeOf, validateItem } from "../form/validate";
import type { Limits } from "../api/useLimits";
import DraftNotice from "./DraftNotice";
import { LostDetails } from "./QuoteFormPage1";
import { useForm } from "./formContext";
import { ZIP_PATTERN } from "../form/postal";

function ItemBlock({ item, index }: { item: Item; index: number }) {
  const f = useForm();
  const size = sizeOf(item, f.limits);
  const preview = useClassPreview(
    size
      ? { weight_lb: size.weight, length_in: size.length, width_in: size.width, height_in: size.height }
      : null,
  );
  const key = (field: string) => `item.${item.key}.${field}`;
  const set = (field: keyof Item, value: string | boolean) =>
    f.change(
      (v) => ({ ...v, items: v.items.map((i) => (i.key === item.key ? { ...i, [field]: value } : i)) }),
      key(String(field)),
    );
  const check = (field: string) => () =>
    f.setProblem(key(field), validateItem(item, f.limits)[key(field)] ?? null);
  const error = (field: string) => f.problems[key(field)];

  const suggested =
    preview.status === "ready"
      ? `Suggested: ${preview.result.suggested_class}`
      : "Suggested: enter weight and size";

  return (
    <fieldset className="item">
      <legend>{`Item ${index + 1}`}</legend>
      <SelectField label="Type" value={item.unitType} onChange={(v) => set("unitType", v as UnitType)}>
        {UNIT_TYPES.map((t) => (
          <option key={t.value} value={t.value}>
            {t.label}
          </option>
        ))}
      </SelectField>
      <TextField
        label="Quantity"
        inputMode="numeric"
        value={item.quantity}
        onChange={(v) => set("quantity", v)}
        onBlur={check("quantity")}
        error={error("quantity")}
      />
      <TextField
        label="Weight"
        suffix="lb"
        inputMode="numeric"
        value={item.weight}
        onChange={(v) => set("weight", v)}
        onBlur={check("weight")}
        error={error("weight")}
      />
      <TextField
        label="Length"
        suffix="in"
        inputMode="numeric"
        value={item.length}
        onChange={(v) => set("length", v)}
        onBlur={check("length")}
        error={error("length")}
      />
      <TextField
        label="Width"
        suffix="in"
        inputMode="numeric"
        value={item.width}
        onChange={(v) => set("width", v)}
        onBlur={check("width")}
        error={error("width")}
      />
      <TextField
        label="Height"
        suffix="in"
        inputMode="numeric"
        value={item.height}
        onChange={(v) => set("height", v)}
        onBlur={check("height")}
        error={error("height")}
      />
      <TextField
        label="Description"
        value={item.description}
        onChange={(v) => set("description", v)}
        onBlur={check("description")}
        error={error("description")}
      />
      <SelectField
        label="Freight class"
        value={item.freightClass}
        onChange={(v) => set("freightClass", v)}
        help={<HelpPopup topic="Freight class" />}
      >
        <option value="">{suggested}</option>
        {FREIGHT_CLASSES.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </SelectField>
      {preview.status === "ready" && <p className="hint">{`Density: ${preview.result.density}`}</p>}
      {preview.status === "error" && <p className="hint">{generalMessages.classPreviewFailed}</p>}
      <CheckField
        label="Stackable"
        checked={item.stackable}
        onChange={(checked) => set("stackable", checked)}
        help={<HelpPopup topic="Stackable" />}
      />
      {index > 0 && (
        <button
          type="button"
          className="secondary"
          aria-label={`Remove item ${index + 1}`}
          onClick={() => f.removeItem(item.key)}
        >
          Remove
        </button>
      )}
    </fieldset>
  );
}

// The body for the price preview, or null while any price input is missing or invalid.
function priceInput(values: FormValues, limits: Limits): PricePreviewInput | null {
  const { origin, destination } = values;
  if (!ZIP_PATTERN.test(origin.postalCode.trim()) || !ZIP_PATTERN.test(destination.postalCode.trim())) {
    return null;
  }
  if (!origin.locationType || !destination.locationType) return null;
  const units = values.items.map((item) => priceUnit(item, limits));
  if (units.some((unit) => unit === null)) return null;
  return {
    origin_postal_code: origin.postalCode.trim(),
    origin_location_type: origin.locationType,
    destination_postal_code: destination.postalCode.trim(),
    destination_location_type: destination.locationType,
    ...(values.liftgate ? { liftgate_requested: true } : {}),
    ...(values.appointment ? { appointment_requested: true } : {}),
    handling_units: units as NonNullable<(typeof units)[number]>[],
  };
}

const money = (total: string) =>
  Number(total).toLocaleString("en-US", { style: "currency", currency: "USD" });

function EstimatePanel() {
  const f = useForm();
  const input = priceInput(f.values, f.limits);
  const estimate = usePricePreview(input);
  return (
    <section className="panel estimate" aria-labelledby="estimate-heading">
      <h2 id="estimate-heading">Your estimate</h2>
      {estimate.status === "idle" && (
        <p className="hint">Your estimate will appear here once the item is filled in.</p>
      )}
      {estimate.status === "loading" && (
        <p className="hint" role="status">
          Updating your estimate…
        </p>
      )}
      {estimate.status === "error" && <p className="hint">{generalMessages.pricePreviewFailed}</p>}
      {estimate.status === "ready" && (
        <>
          <ul className="rows">
            {estimate.result.prices.map((price) => (
              <li key={price.carrier.code as string} className="estimate-row">
                <span className="carrier">{price.carrier.name as string}</span>
                <span className="total">{money(price.total)}</span>
                <span className="days">
                  {price.transit_days === 1 ? "1 day" : `${price.transit_days} days`}
                </span>
                <HelpPopup topic="Estimate details">
                  <ul className="line-items">
                    {price.line_items.map((line, i) => (
                      <li key={i}>
                        {line.description} {money(line.amount)}
                      </li>
                    ))}
                  </ul>
                </HelpPopup>
              </li>
            ))}
          </ul>
          <p className="hint">{estimate.result.note}</p>
        </>
      )}
    </section>
  );
}

export default function QuoteFormPage2() {
  const f = useForm();
  const navigate = useNavigate();
  if (!f.page1Done) return <LostDetails />;
  const working = f.phase === "creating" || f.phase === "quotes";

  return (
    <form
      className="form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        f.submit();
      }}
    >
      <div className="panel">
        <h1>What are you shipping?</h1>
        <DraftNotice />
        {f.values.items.map((item, index) => (
          <ItemBlock key={item.key} item={item} index={index} />
        ))}
        <button type="button" className="secondary" onClick={f.addItem}>
          Add another item
        </button>
      </div>
      <EstimatePanel />
      {working && (
        <p role="status" className="notice">
          Getting your quotes
        </p>
      )}
      {f.phase === "createFailed" && <p className="field-error">{generalMessages.createFailed}</p>}
      {f.phase === "quotesFailed" && (
        <p className="field-error">
          {generalMessages.quotesFailed}{" "}
          <button type="button" onClick={f.submit}>
            Try again
          </button>
        </p>
      )}
      {f.general && <p className="field-error">{f.general}</p>}
      <div className="actions">
        <button type="button" className="secondary" onClick={() => navigate("/")}>
          Back
        </button>
        <button type="submit" disabled={working}>
          Get quotes
        </button>
      </div>
    </form>
  );
}
