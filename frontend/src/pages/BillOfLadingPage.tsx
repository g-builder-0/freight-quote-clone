import { useParams } from "react-router";
import {
  readBillOfLading,
  readBooking,
  type BillOfLading,
  type Booking,
} from "../api/bookingReads";
import { useLoaded, type Read } from "../api/useLoaded";
import { accessorialName, cityLine, pounds, sizeInches, unitTypeName } from "../confirmation/format";
import { confirmationMessages } from "../confirmation/messages";
import { dayLabel } from "../quotes/format";
import { DocumentBar, DocumentProblem, PageSize } from "./documentFrame";

type Document = { booking: Booking; bol: BillOfLading };

// The booking (for its status) and the bill of lading, read together.
async function loadDocument(id: number): Promise<Read<Document>> {
  const [booking, bol] = await Promise.all([readBooking(id), readBillOfLading(id)]);
  if (booking.kind === "notFound" || bol.kind === "notFound") return { kind: "notFound" };
  if (booking.kind !== "ok" || bol.kind !== "ok") return { kind: "failed" };
  return { kind: "ok", data: { booking: booking.data, bol: bol.data } };
}

type Party = BillOfLading["shipper"];

function PartyBlock({ title, party }: { title: string; party: Party }) {
  return (
    <section role="group" aria-label={title} className="party">
      <h2>{title}</h2>
      <p>{party.name}</p>
      <p>{party.street}</p>
      <p>{cityLine(party.city, party.state, party.postal_code)}</p>
      <p>{party.phone}</p>
      <p>{party.email}</p>
    </section>
  );
}

export default function BillOfLadingPage() {
  const params = useParams();
  const id = /^\d+$/.test(params.id ?? "") ? Number(params.id) : null;
  const { state, retry } = useLoaded(id, loadDocument);
  if (state.status === "loading") {
    return <p role="status">{confirmationMessages.billOfLadingLoading}</p>;
  }
  if (state.status !== "ready" || id === null) {
    return (
      <DocumentProblem
        kind={state.status === "error" ? "error" : "notFound"}
        failedText={confirmationMessages.billOfLadingFailed}
        retry={retry}
      />
    );
  }
  const { booking, bol } = state.data;
  return (
    <div className="document">
      <PageSize size="letter" margin="0.5in" />
      <DocumentBar id={id} />
      {booking.status === "cancelled" && (
        <p role="status" className="banner">
          {confirmationMessages.cancelledBanner}
        </p>
      )}
      <article className="bol" aria-label={`Bill of lading ${bol.number}`}>
        <header>
          <h1>Bill of lading</h1>
          <p className="booking-number">{bol.number}</p>
        </header>
        <dl className="facts">
          <div>
            <dt>Booking date</dt>
            <dd>{dayLabel(bol.booking_date)}</dd>
          </div>
          <div>
            <dt>Pickup date</dt>
            <dd>{dayLabel(bol.pickup_date)}</dd>
          </div>
          <div>
            <dt>Carrier</dt>
            <dd>{bol.carrier.name}</dd>
          </div>
        </dl>
        <div className="parties">
          <PartyBlock title="Shipper" party={bol.shipper} />
          <PartyBlock title="Consignee" party={bol.consignee} />
        </div>
        <table className="units">
          <thead>
            <tr>
              <th scope="col">Qty</th>
              <th scope="col">Type</th>
              <th scope="col">Description</th>
              <th scope="col">Class</th>
              <th scope="col">Weight (each)</th>
              <th scope="col">Size (each)</th>
              <th scope="col">NMFC</th>
              <th scope="col">Stackable</th>
            </tr>
          </thead>
          <tbody>
            {bol.units.map((unit, index) => (
              <tr key={index}>
                <td>{unit.quantity}</td>
                <td>{unitTypeName(unit.unit_type)}</td>
                <td>{unit.commodity_description}</td>
                <td>{unit.freight_class}</td>
                <td>{pounds(unit.weight_lb)}</td>
                <td>{sizeInches(unit.length_in, unit.width_in, unit.height_in)}</td>
                <td>{unit.nmfc_code || "—"}</td>
                <td>{unit.stackable ? "Yes" : "No"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          <span className="label-text">Total weight</span> {pounds(bol.total_weight_lb)}
        </p>
        <p>
          <span className="label-text">Accessorials</span>{" "}
          {bol.accessorials.length > 0 ? bol.accessorials.map(accessorialName).join(", ") : "None"}
        </p>
        <p>
          <span className="label-text">Special instructions</span>{" "}
          {bol.special_instructions || "None"}
        </p>
        <div className="signatures">
          <div>Shipper signature and date</div>
          <div>Driver signature and date</div>
        </div>
      </article>
    </div>
  );
}
