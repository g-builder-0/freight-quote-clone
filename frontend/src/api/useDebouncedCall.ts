import { useEffect, useRef, useState } from "react";

// How long the shipper must stop typing before a live preview is requested.
export const PREVIEW_DELAY_MS = 400;

export type CallState<R> =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; result: R }
  | { status: "error" };

// Runs `call(input)` once the input has been steady for PREVIEW_DELAY_MS. A null input means
// "not ready": no call is made. An answer that arrives after the input changed is thrown away.
export function useDebouncedCall<I, R>(
  input: I | null,
  call: (input: I) => Promise<R | null>,
): CallState<R> {
  const [answer, setAnswer] = useState<{ key: string; state: CallState<R> } | null>(null);
  const callRef = useRef(call);
  useEffect(() => {
    callRef.current = call;
  });
  const key = input === null ? "" : JSON.stringify(input);

  useEffect(() => {
    if (key === "") return;
    let cancelled = false;
    const timer = setTimeout(() => {
      callRef
        .current(JSON.parse(key) as I)
        .then((result) => {
          if (!cancelled) {
            setAnswer({ key, state: result === null ? { status: "error" } : { status: "ready", result } });
          }
        })
        .catch(() => {
          if (!cancelled) setAnswer({ key, state: { status: "error" } });
        });
    }, PREVIEW_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [key]);

  if (key === "") return { status: "idle" };
  // An answer belongs to the input it was asked for; for any other input we are still waiting.
  return answer?.key === key ? answer.state : { status: "loading" };
}
