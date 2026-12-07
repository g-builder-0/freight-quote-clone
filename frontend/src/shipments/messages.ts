export const shipmentMessages = {
  loading: "Loading your shipments…",
  loadFailed: "We could not load your shipments. Try again.",
  noSuchPage: "That page does not exist.",
  empty: "You have no shipments yet.",
  noneMatch: "No shipments match these filters.",
  copyFailed: "We could not copy that shipment. Try again.",
  copyNotFound: "We could not find the original request for that shipment.",
};

export const shipmentCount = (count: number) =>
  count === 1 ? "1 shipment" : `${count.toLocaleString("en-US")} shipments`;

// Shown on the quote form after "Book again".
export const copiedFrom = (bookingNumber: string) =>
  `We copied the route and items from ${bookingNumber}. Choose a new pickup date.`;
