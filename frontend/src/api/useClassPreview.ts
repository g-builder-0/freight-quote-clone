import { client } from "./client";
import type { components } from "./schema";
import { useDebouncedCall, type CallState } from "./useDebouncedCall";

export type ClassPreviewInput = components["schemas"]["ClassPreview"];
export type ClassPreviewResult = components["schemas"]["ClassPreviewResult"];

// POST /api/class-preview/ for one item, after the shipper pauses. Null input: no call.
export function useClassPreview(input: ClassPreviewInput | null): CallState<ClassPreviewResult> {
  return useDebouncedCall(input, async (body) => {
    const { data } = await client.POST("/api/class-preview/", { body });
    return data ?? null;
  });
}
