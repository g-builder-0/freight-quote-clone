import { formFromRequest } from "../form/refill";
import { saveDraft } from "../form/draft";
import { client } from "./client";

export type CopyResult = "copied" | "notFound" | "failed";

// "Book again": reads the quote request behind a past shipment and keeps it, with the pickup date
// left blank (that date has passed), as the quote-form draft for this account. The form opens from
// that draft. Contacts and instructions belong to the booking, so they are not copied (D-029).
export async function copyShipmentToDraft(email: string, quoteRequestId: number): Promise<CopyResult> {
  try {
    const { data, response } = await client.GET("/api/quote-requests/{id}/", {
      params: { path: { id: quoteRequestId } },
    });
    if (data === undefined) return response.status === 404 ? "notFound" : "failed";
    const values = { ...formFromRequest(data), pickupDate: "" };
    saveDraft(email, { values, page1Done: false }, new Date());
    return "copied";
  } catch {
    return "failed";
  }
}
