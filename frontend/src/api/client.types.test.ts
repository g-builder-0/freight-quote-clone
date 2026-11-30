import { expect, test } from "vitest";
import { client } from "./client";

// `npm run typecheck` compiles this file. Each @ts-expect-error line below is a
// call that MUST fail to compile; if TypeScript ever stops catching one, the
// directive itself becomes an error and the typecheck fails.
async function callsThatMustNotCompile() {
  // @ts-expect-error  no such path in the API
  await client.GET("/api/nope/");

  await client.POST("/api/bookings/{id}/cancel/", {
    params: { path: { id: 1 } },
    // @ts-expect-error  the cancel body has `reason`, not `nope`
    body: { nope: "x" },
  });

  const { data } = await client.GET("/api/limits/");
  // @ts-expect-error  the limits response has `unit`, not `units`
  return data?.units;
}

test("the typed client rejects wrong calls when compiled", () => {
  // Never called: the compile-time checks above are the test.
  expect(typeof callsThatMustNotCompile).toBe("function");
});
