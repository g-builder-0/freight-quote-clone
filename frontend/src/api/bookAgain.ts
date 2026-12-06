import { formFromRequest } from "../form/refill";
import { saveContactSource } from "../booking/contactSource";
import { saveDraft } from "../form/draft";
import { client } from "./client";

export type CopyResult = "copied" | "notFound" | "failed";

// "Book again": reads the quote request behind a past shipment and keeps it, with the pickup date
// left blank (that date has passed), as the quote-form draft for this account. The form opens from
// that draft. Instructions are never copied (D-029, D-033). The contacts are not copied here: a
// pointer to the booking is kept instead, and the booking page reads them from the server when
// it opens (D-031, D-032).
export async function copyShipmentToDraft(
  email: string,
  quoteRequestId: number,
  bookingId: number,
): Promise<CopyResult> {
  try {
    const { data, response } = await client.GET("/api/quote-requests/{id}/", {
      params: { path: { id: quoteRequestId } },
    });
    if (data === undefined) return response.status === 404 ? "notFound" : "failed";
    const values = { ...formFromRequest(data), pickupDate: "" };
    const now = new Date();
    saveDraft(email, { values, page1Done: false }, now);
    saveContactSource(email, bookingId, now);
    return "copied";
  } catch {
    return "failed";
  }
}
