export const confirmationMessages = {
  loading: "Loading your booking…",
  loadFailed: "We could not load your booking. Please try again.",
  notFound: "We could not find this booking.",
  dateUnavailable: "Date unavailable",
  cancelBody: "This can't be undone. To ship again, you'll need new quotes.",
  reasonMissing: "Enter a reason for cancelling.",
  cancelFailed: "We could not cancel this booking. Please try again.",
  notYet: "Not yet",
  noLabels: "No labels for a cancelled booking.",
  cancelledBanner: "Cancelled. Do not ship on this document.",
  billOfLadingLoading: "Loading the bill of lading…",
  billOfLadingFailed: "We could not load the bill of lading. Please try again.",
  labelsLoading: "Loading the labels…",
  labelsFailed: "We could not load the labels. Please try again.",
};

export function reasonTooLong(max: number): string {
  return `A reason can be at most ${max} characters.`;
}
