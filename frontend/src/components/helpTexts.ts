// The six help pop-up texts. Graham approved this exact wording on 2026-11-30 ("i approve all 6");
// see docs/slices/slice_05_screen_1_quote_form.md. Change a word only with his approval.
// None states a fee or limit the API owns.
export const HELP_TEXTS = {
  "Location type":
    "Tell us what kind of place this is. A residential address, a limited-access site, or a construction site adds a fee, which you'll see in your estimate. A business with a loading dock adds none.",
  Liftgate:
    "A liftgate is a lift on the back of the truck that lowers your freight to the ground. Choose it if the location has no loading dock. It adds a fee, which you'll see in your estimate.",
  Appointment:
    "Choose this if the receiver needs the carrier to arrange a delivery time with them first. It adds a fee, shown in your estimate. You'll be asked for the receiver's phone number when you book, so the carrier can set it up.",
  "Freight class":
    "Freight class is a standard number carriers use to price freight. We suggest one from your item's weight and size. Change it only if you know your freight belongs in a different class.",
  Stackable:
    "Check this if other freight can safely be placed on top of this item. It appears on your bill of lading and does not change your price.",
  "Estimate details":
    "This shows what makes up each estimate: the line-haul charge, fuel, and any extras like liftgate or residential delivery. It's an estimate only. Your final price is set when you request quotes.",
} as const;

export type HelpTopic = keyof typeof HELP_TEXTS;
