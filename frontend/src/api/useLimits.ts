import { useEffect, useState } from "react";
import { client } from "./client";
import type { components } from "./schema";

export type Limits = components["schemas"]["Limits"];

export type LimitsState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; limits: Limits };

// Reads GET /api/limits/. Screens use this hook, never the client directly.
export function useLimits(): LimitsState {
  const [state, setState] = useState<LimitsState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    client
      .GET("/api/limits/")
      .then(({ data }) => {
        if (cancelled) return;
        setState(data ? { status: "ready", limits: data } : { status: "error" });
      })
      .catch(() => {
        if (!cancelled) setState({ status: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}
