import { client } from "./client";
import type { components } from "./schema";
import { useDebouncedCall, type CallState } from "./useDebouncedCall";

export type PricePreviewInput = components["schemas"]["PricePreview"];
export type PricePreviewResult = components["schemas"]["PricePreviewResult"];

// POST /api/price-preview/ for the whole shipment, after the shipper pauses. Null input: no call.
export function usePricePreview(input: PricePreviewInput | null): CallState<PricePreviewResult> {
  return useDebouncedCall(input, async (body) => {
    const { data } = await client.POST("/api/price-preview/", { body });
    return data ?? null;
  });
}
