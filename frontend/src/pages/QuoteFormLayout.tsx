import { useCallback, useEffect, useRef, useState } from "react";
import { Outlet, useNavigate } from "react-router";
import Skeleton from "../components/Skeleton";
import { createQuoteRequest, createQuotes } from "../api/createQuotes";
import type { SavedRequest } from "../api/useQuotesScreen";
import { useLimits, type Limits } from "../api/useLimits";
import { generalMessages, mapApiErrors } from "../form/messages";
import { emptyForm, emptyItem, type FormValues, type Item } from "../form/types";
import { formFromRequest } from "../form/refill";
import { validatePage2, type Problems } from "../form/validate";
import { Context, type Phase } from "./formContext";

// Holds everything the shipper has typed for both pages, so Back and the browser's back button
// keep it. A reload starts again from empty (see the spec: question 2).
export default function QuoteFormLayout() {
  const limitsState = useLimits();
  if (limitsState.status === "loading") return <Skeleton message="Loading…" variant="panel" />;
  if (limitsState.status === "error") return <p>{generalMessages.pageFailed}</p>;
  return <FormState limits={limitsState.limits} />;
}

function FormState({ limits }: { limits: Limits }) {
  const navigate = useNavigate();
  const [values, setValues] = useState<FormValues>(emptyForm);
  const [problems, setProblemsState] = useState<Problems>({});
  const [page1Done, setPage1Done] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [general, setGeneral] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const nextKey = useRef(2);
  const busy = useRef(false); // one click sends one request, even if the button is clicked twice
  const savedRequestId = useRef<number | null>(null);
  const touched = useRef(false); // the form holds typed or refilled values
  const latest = useRef(values);
  useEffect(() => {
    latest.current = values;
  });

  const setProblem = useCallback((key: string, message: string | null) => {
    setProblemsState((current) => {
      const next = { ...current };
      if (message) next[key] = message;
      else delete next[key];
      return next;
    });
  }, []);

  const change = useCallback((update: (v: FormValues) => FormValues, clearKey?: string) => {
    // Any edit means the saved request (if there is one) no longer matches the form.
    savedRequestId.current = null;
    touched.current = true;
    setValues(update);
    if (clearKey) setProblem(clearKey, null);
  }, [setProblem]);

  const addItem = () => {
    const item: Item = emptyItem(nextKey.current++);
    change((v) => ({ ...v, items: [...v.items, item] }));
  };
  const removeItem = (key: number) =>
    change((v) => ({ ...v, items: v.items.filter((i) => i.key !== key) }));

  const refillFrom = useCallback((request: SavedRequest) => {
    const refilled = formFromRequest(request);
    savedRequestId.current = null;
    touched.current = true;
    nextKey.current = refilled.items.length + 1;
    setValues(refilled);
    setProblemsState({});
    setGeneral(null);
    setNotice(null);
    setPage1Done(true);
  }, []);

  const keepOrRefillFrom = useCallback(
    (request: SavedRequest) => {
      if (!touched.current) refillFrom(request);
    },
    [refillFrom],
  );

  const startBlank = useCallback(() => {
    savedRequestId.current = null;
    touched.current = false;
    nextKey.current = 2;
    setValues(emptyForm());
    setProblemsState({});
    setGeneral(null);
    setNotice(null);
    setPage1Done(false);
  }, []);

  function showServerErrors(body: unknown, goTo: "stay" | "auto") {
    const mapped = mapApiErrors(body, latest.current, limits);
    setProblemsState(mapped.problems);
    setGeneral(mapped.general);
    if (goTo === "auto" && mapped.onPage1) navigate("/");
  }

  async function run() {
    setGeneral(null);
    let id = savedRequestId.current;
    if (id === null) {
      setPhase("creating");
      const created = await createQuoteRequest(latest.current);
      if (created.kind === "invalid") {
        showServerErrors(created.body, "auto");
        setPhase("idle");
        return;
      }
      if (created.kind === "failed") {
        setPhase("createFailed");
        return;
      }
      id = created.value;
      savedRequestId.current = id;
    }
    setPhase("quotes");
    const quotes = await createQuotes(id);
    if (quotes.kind === "invalid") {
      showServerErrors(quotes.body, "auto");
      setPhase("idle");
      return;
    }
    if (quotes.kind === "failed") {
      setPhase("quotesFailed");
      return;
    }
    // These quotes now belong to the saved request; pressing "Get quotes" again makes a new one.
    savedRequestId.current = null;
    setPhase("idle");
    navigate(`/requests/${id}/quotes`);
  }

  function submit() {
    if (busy.current) return;
    const found = validatePage2(latest.current, limits);
    if (Object.keys(found).length > 0) {
      setProblemsState((current) => ({ ...current, ...found }));
      return;
    }
    busy.current = true;
    run().finally(() => {
      busy.current = false;
    });
  }

  return (
    <Context.Provider
      value={{
        values,
        limits,
        problems,
        setProblem,
        setProblems: setProblemsState,
        change,
        addItem,
        removeItem,
        page1Done,
        setPage1Done,
        notice,
        setNotice,
        general,
        phase,
        submit,
        refillFrom,
        keepOrRefillFrom,
        startBlank,
      }}
    >
      <Outlet />
    </Context.Provider>
  );
}
