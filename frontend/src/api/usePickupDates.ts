import { useEffect, useState } from "react";
import { client } from "./client";
import { isRealDay } from "./shipmentReads";

// Reads GET /api/pickup-dates/: the next dates the API accepts as a pickup date (Slice 20). The API
// owns that rule, so the page works out none of them. Until the answer comes, or if it cannot be
// read, the list is empty and the page simply shows no quick choices (D-096).
export function usePickupDates(): string[] {
  const [dates, setDates] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    client
      .GET("/api/pickup-dates/")
      .then(({ data }) => {
        if (!cancelled && data) setDates(data.dates.filter(isRealDay));
      })
      .catch(() => {
        // no quick choices; the form works without them
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return dates;
}
