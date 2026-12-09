import { useEffect } from "react";
import { useNavigate } from "react-router";
import { usePickupDates } from "../api/usePickupDates";
import { CheckField, SelectField, TextField } from "../components/Fields";
import HelpPopup from "../components/HelpPopup";
import { generalMessages } from "../form/messages";
import { STATES } from "../form/states";
import { LOCATION_TYPES, type Address } from "../form/types";
import { validatePage1 } from "../form/validate";
import { dayLabel } from "../quotes/format";
import Hero from "../components/Hero";
import DraftNotice from "./DraftNotice";
import { useForm } from "./formContext";

// Opening or reloading /items with nothing typed lands here, with a plain message saying why.
// When the browser kept a draft whose first page is not finished, the first page opens with what
// was typed and a note to check it, instead of saying the details were lost.
export function LostDetails() {
  const { setNotice, restored } = useForm();
  const navigate = useNavigate();
  useEffect(() => {
    setNotice(restored ? generalMessages.draftCheck : generalMessages.lostDetails);
    navigate("/", { replace: true });
  }, [setNotice, navigate, restored]);
  return null;
}

// Quick pickup dates (Slice 20): the API's next two valid dates as buttons under the date box.
// Pressing one fills the box; the shipper can still type any date. Nothing shows if the API's
// answer is missing.
function PickupChoices({ value, onPick }: { value: string; onPick: (date: string) => void }) {
  const dates = usePickupDates();
  if (dates.length === 0) return null;
  return (
    <div role="group" aria-label="Quick pickup dates" className="pickup-choices">
      {dates.map((date, index) => (
        <button
          key={date}
          type="button"
          className="secondary choice"
          aria-pressed={value === date}
          onClick={() => onPick(date)}
        >
          {index === 0 ? `Next business day: ${dayLabel(date)}` : dayLabel(date)}
        </button>
      ))}
    </div>
  );
}

function AddressGroup({
  side,
  title,
  typeTitle,
}: {
  side: "origin" | "destination";
  title: string;
  typeTitle: string;
}) {
  const f = useForm();
  const address = f.values[side];
  const set = (field: keyof Address, value: string) =>
    f.change((v) => ({ ...v, [side]: { ...v[side], [field]: value } }), `${side}.${field}`);
  const check = (field: keyof Address) => () => {
    const key = `${side}.${field}`;
    f.setProblem(key, validatePage1(f.values)[key] ?? null);
  };
  const error = (field: keyof Address) => f.problems[`${side}.${field}`];

  return (
    <>
      <fieldset>
        <legend>{title}</legend>
        <TextField
          label="Street address"
          value={address.street}
          onChange={(v) => set("street", v)}
          onBlur={check("street")}
          error={error("street")}
        />
        <TextField
          label="City"
          value={address.city}
          onChange={(v) => set("city", v)}
          onBlur={check("city")}
          error={error("city")}
        />
        <SelectField
          label="State"
          value={address.state}
          onChange={(v) => set("state", v)}
          onBlur={check("state")}
          error={error("state")}
        >
          <option value="">Choose a state</option>
          {STATES.map((s) => (
            <option key={s.code} value={s.code}>
              {s.name} ({s.code})
            </option>
          ))}
        </SelectField>
        <TextField
          label="ZIP code"
          inputMode="numeric"
          value={address.postalCode}
          onChange={(v) => set("postalCode", v)}
          onBlur={check("postalCode")}
          error={error("postalCode")}
        />
      </fieldset>
      <fieldset>
        <legend>{typeTitle}</legend>
        <HelpPopup topic="Location type" />
        {LOCATION_TYPES.map((type) => (
          <div className="field check" key={type.value}>
            <label>
              <input
                type="radio"
                name={`${side}-location-type`}
                value={type.value}
                checked={address.locationType === type.value}
                onChange={() => set("locationType", type.value)}
              />
              {type.label}
            </label>
          </div>
        ))}
        {error("locationType") && <p className="field-error">{error("locationType")}</p>}
      </fieldset>
    </>
  );
}

export default function QuoteFormPage1() {
  const f = useForm();
  const navigate = useNavigate();

  function next() {
    const found = validatePage1(f.values);
    f.setProblems({ ...f.problems, ...found });
    if (Object.keys(found).length > 0) return;
    f.setNotice(null);
    f.setPage1Done(true);
    navigate("/items");
  }

  return (
    <>
    <Hero />
      <form
        className="panel form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          next();
        }}
      >
        <h1>Where is your freight going?</h1>
        <DraftNotice />
        {f.notice && (
          <p role="status" className="notice">
            {f.notice}
          </p>
        )}
        <AddressGroup side="origin" title="Pickup location" typeTitle="Pickup location type" />
        <AddressGroup side="destination" title="Delivery location" typeTitle="Delivery location type" />
        <TextField
          label="Pickup date"
          type="date"
          value={f.values.pickupDate}
          onChange={(v) => f.change((values) => ({ ...values, pickupDate: v }), "pickupDate")}
          onBlur={() => f.setProblem("pickupDate", validatePage1(f.values).pickupDate ?? null)}
          error={f.problems.pickupDate}
        />
        <PickupChoices
          value={f.values.pickupDate}
          onPick={(date) => f.change((values) => ({ ...values, pickupDate: date }), "pickupDate")}
        />
        <fieldset>
          <legend>Extra services</legend>
          <CheckField
            label="Liftgate"
            checked={f.values.liftgate}
            onChange={(checked) => f.change((v) => ({ ...v, liftgate: checked }))}
            help={<HelpPopup topic="Liftgate" />}
          />
          <CheckField
            label="Appointment"
            checked={f.values.appointment}
            onChange={(checked) => f.change((v) => ({ ...v, appointment: checked }))}
            help={<HelpPopup topic="Appointment" />}
          />
        </fieldset>
        <div className="actions">
          <button type="submit">Next</button>
        </div>
      </form>
    </>
  );
}
