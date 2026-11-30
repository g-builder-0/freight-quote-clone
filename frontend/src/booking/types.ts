export type ContactValues = { name: string; phone: string; email: string };

export type BookingValues = {
  shipper: ContactValues;
  receiver: ContactValues;
  instructions: string;
};

export function emptyBooking(): BookingValues {
  return {
    shipper: { name: "", phone: "", email: "" },
    receiver: { name: "", phone: "", email: "" },
    instructions: "",
  };
}
