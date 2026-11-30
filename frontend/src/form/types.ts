import type { components } from "../api/schema";

export type LocationType = components["schemas"]["LocationTypeEnum"];
export type UnitType = components["schemas"]["UnitTypeEnum"];
export type FreightClass = components["schemas"]["FreightClassEnum"];

export const LOCATION_TYPES: { value: LocationType; label: string }[] = [
  { value: "business_dock", label: "Business with a loading dock" },
  { value: "residential", label: "Residential" },
  { value: "limited_access", label: "Limited access" },
  { value: "construction_site", label: "Construction site" },
];

export const UNIT_TYPES: { value: UnitType; label: string }[] = [
  { value: "pallet", label: "Pallet" },
  { value: "crate", label: "Crate" },
  { value: "drum", label: "Drum" },
  { value: "carton", label: "Carton" },
];

// The classes the API accepts (the schema's FreightClassEnum; the type below makes the compiler
// reject a value the API does not know).
export const FREIGHT_CLASSES: FreightClass[] = [
  "50", "55", "60", "65", "70", "77.5", "85", "92.5", "100",
  "110", "125", "150", "175", "200", "250", "300", "400", "500",
];

export type Address = {
  street: string;
  city: string;
  state: string;
  postalCode: string;
  locationType: LocationType | "";
};

export type Item = {
  key: number; // identifies the block on screen only; never sent
  unitType: UnitType;
  quantity: string;
  weight: string;
  length: string;
  width: string;
  height: string;
  description: string;
  freightClass: string; // "" means "use the suggested class"
  stackable: boolean;
};

export type FormValues = {
  origin: Address;
  destination: Address;
  pickupDate: string;
  liftgate: boolean;
  appointment: boolean;
  items: Item[];
};

export function emptyAddress(): Address {
  return { street: "", city: "", state: "", postalCode: "", locationType: "" };
}

export function emptyItem(key: number): Item {
  return {
    key,
    unitType: "pallet",
    quantity: "1",
    weight: "",
    length: "",
    width: "",
    height: "",
    description: "",
    freightClass: "",
    stackable: false,
  };
}

export function emptyForm(): FormValues {
  return {
    origin: emptyAddress(),
    destination: emptyAddress(),
    pickupDate: "",
    liftgate: false,
    appointment: false,
    items: [emptyItem(1)],
  };
}
