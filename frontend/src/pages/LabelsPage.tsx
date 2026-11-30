import { useParams } from "react-router";
import { Link } from "react-router";
import { readBooking, readLabels, type Label } from "../api/bookingReads";
import { useLoaded, type Read } from "../api/useLoaded";
import Barcode from "../components/Barcode";
import { cityLine, pounds, unitTypeName } from "../confirmation/format";
import { confirmationMessages } from "../confirmation/messages";
import { dayLabel } from "../quotes/format";
import { DocumentBar, DocumentProblem, PageSize } from "./documentFrame";

type Sheet = { labels: Label[] | null }; // null: the booking is cancelled, so there are none

// The booking first (a cancelled booking has no labels and the labels are never requested).
async function loadSheet(id: number): Promise<Read<Sheet>> {
  const booking = await readBooking(id);
  if (booking.kind !== "ok") return booking;
  if (booking.data.status === "cancelled") return { kind: "ok", data: { labels: null } };
  const labels = await readLabels(id);
  if (labels.kind !== "ok") return labels;
  return { kind: "ok", data: { labels: labels.data } };
}

export default function LabelsPage() {
  const params = useParams();
  const id = /^\d+$/.test(params.id ?? "") ? Number(params.id) : null;
  const { state, retry } = useLoaded(id, loadSheet);
  if (state.status === "loading") return <p role="status">{confirmationMessages.labelsLoading}</p>;
  if (state.status !== "ready" || id === null) {
    return (
      <DocumentProblem
        kind={state.status === "error" ? "error" : "notFound"}
        failedText={confirmationMessages.labelsFailed}
        retry={retry}
      />
    );
  }
  const { labels } = state.data;
  if (labels === null) {
    return (
      <section className="panel">
        <p>{confirmationMessages.noLabels}</p>
        <Link className="button secondary" to={`/bookings/${id}`}>
          Back to booking
        </Link>
      </section>
    );
  }
  return (
    <div className="document labels">
      <PageSize size="4in 6in" margin="0" />
      <DocumentBar id={id} />
      {labels.map((label) => (
        <article
          key={label.unit_number}
          className="label"
          aria-label={`Label ${label.unit_number} of ${label.total_units}`}
        >
          <header>
            <span className="booking-number">{label.booking_number}</span>
            <span className="unit-count">
              {label.unit_number} of {label.total_units}
            </span>
          </header>
          <p className="label-text">From</p>
          <p>
            {label.shipper_name}
            <br />
            {cityLine(label.shipper_city, label.shipper_state)}
          </p>
          <p className="label-text">To</p>
          <p className="consignee">
            {label.consignee_name}
            <br />
            {cityLine(label.consignee_city, label.consignee_state, label.destination_postal_code)}
          </p>
          <p>
            {label.carrier_name} · Pickup {dayLabel(label.pickup_date)}
          </p>
          <p>
            {unitTypeName(label.unit_type)} · {pounds(label.weight_lb)} · Class {label.freight_class}
          </p>
          <p>{label.commodity_description}</p>
          <div className="barcode-box">
            <Barcode value={label.barcode} />
            <p className="barcode-text">{label.barcode}</p>
          </div>
        </article>
      ))}
    </div>
  );
}
