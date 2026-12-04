export const shipmentMessages = {
  loading: "Loading your shipments…",
  loadFailed: "We could not load your shipments. Try again.",
  noSuchPage: "That page does not exist.",
  empty: "You have no shipments yet.",
  noneMatch: "No shipments match this status.",
};

export const shipmentCount = (count: number) =>
  count === 1 ? "1 shipment" : `${count.toLocaleString("en-US")} shipments`;
