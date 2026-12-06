import { createContext, useContext } from "react";
import type { Limits } from "../api/useLimits";
import type { SavedRequest } from "../api/useQuotesScreen";
import type { FormValues } from "../form/types";
import type { Problems } from "../form/validate";

export type Phase = "idle" | "creating" | "quotes" | "quotesFailed" | "createFailed";

export type FormContext = {
  values: FormValues;
  limits: Limits;
  problems: Problems;
  setProblem: (key: string, message: string | null) => void;
  setProblems: (problems: Problems) => void;
  change: (update: (values: FormValues) => FormValues, clearKey?: string) => void;
  addItem: () => void;
  removeItem: (key: number) => void;
  page1Done: boolean;
  setPage1Done: (done: boolean) => void;
  notice: string | null;
  setNotice: (text: string | null) => void;
  restored: boolean; // the form was filled in from a draft kept in the browser (Slice 11)
  general: string | null;
  phase: Phase;
  submit: () => void;
  // For the quotes screen: leave it for the form.
  refillFrom: (request: SavedRequest) => void; // form = the saved request
  keepOrRefillFrom: (request: SavedRequest) => void; // keep typed values; else the saved request
  startBlank: () => void;
};

export const Context = createContext<FormContext | null>(null);

export function useForm(): FormContext {
  const context = useContext(Context);
  if (!context) throw new Error("useForm must be used inside QuoteFormLayout");
  return context;
}
