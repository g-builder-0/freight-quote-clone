import { useCallback, useEffect, useRef, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router";
import Skeleton from "../components/Skeleton";
import { createQuoteRequest, createQuotes } from "../api/createQuotes";
import type { SavedRequest } from "../api/useQuotesScreen";
import { useLimits, type Limits } from "../api/useLimits";
import { generalMessages, mapApiErrors, tooFastMessage } from "../form/messages";
import { emptyForm, emptyItem, type FormValues, type Item } from "../form/types";
import { clearContactSource } from "../booking/contactSource";
import { clearDraft, loadDraft, saveDraft } from "../form/draft";
import { formFromRequest } from "../form/refill";
import { copiedFrom } from "../shipments/messages";
import { useAccount } from "../account/useAccount";
import { validatePage2, type Problems } from "../form/validate";
import { Context, type Phase } from "./formContext";

// Holds everything the shipper has typed for both pages, so Back and the browser's back button
// keep it. A copy is also kept in the browser (form/draft.ts), so a reload, a closed tab or a lost
// connection does not lose it (Slice 11).
export default function QuoteFormLayout() {
  const limitsState = useLimits();
  if (limitsState.status === "loading") return <Skeleton message="Loading…" variant="panel" />;
  if (limitsState.status === "error") return <p>{generalMessages.pageFailed}</p>;
  return <FormState limits={limitsState.limits} />;
}

function FormState({ limits }: { limits: Limits }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { state: account } = useAccount();
  const email = account.status === "signedIn" ? account.email : null;
  // "Book again" sends the shipper here with the booking number; a reload brings it back from the
  // draft instead (the navigation state is removed below).
  const copied = (location.state as { copiedFrom?: string } | null)?.copiedFrom ?? null;
  // Read once, when the form opens: what the browser kept from before.
  const [draft] = useState(() => (email ? loadDraft(email, new Date()) : null));
  const [values, setValues] = useState<FormValues>(() => draft?.values ?? emptyForm());
  const [problems, setProblemsState] = useState<Problems>({});
  const [page1Done, setPage1Done] = useState(draft?.page1Done ?? false);
  const [restored, setRestored] = useState(draft !== null && copied === null);
  const [notice, setNotice] = useState<string | null>(copied ? copiedFrom(copied) : null);
  const [general, setGeneral] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const nextKey = useRef(draft ? draft.values.items.length + 1 : 2);
  const busy = useRef(false); // one click sends one request, even if the button is clicked twice
  const savedRequestId = useRef<number | null>(null);
  const touched = useRef(draft !== null); // the form holds typed, refilled or restored values
  const latest = useRef(values);
  useEffect(() => {
    latest.current = values;
  });

  // Keep a copy in the browser after every change (nothing is written until something was typed).
  useEffect(() => {
    if (email && touched.current) saveDraft(email, { values, page1Done }, new Date());
  }, [email, values, page1Done]);

  // The "copied from" note is shown once: remove it from the history entry, so a reload shows the
  // kept-draft note instead.
  useEffect(() => {
    if (copied) navigate(location.pathname, { replace: true, state: null });
  }, [copied, location.pathname, navigate]);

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
    if (email) {
      clearDraft(email);
      clearContactSource(email); // nothing is being repeated any more
    }
    setRestored(false);
    savedRequestId.current = null;
    touched.current = false;
    nextKey.current = 2;
    setValues(emptyForm());
    setProblemsState({});
    setGeneral(null);
    setNotice(null);
    setPage1Done(false);
  }, [email]);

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
      if (created.kind === "throttled") {
        setGeneral(tooFastMessage(created.seconds));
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
    if (quotes.kind === "throttled") {
      // The request is saved (savedRequestId stays), so pressing again repeats only this call.
      setGeneral(tooFastMessage(quotes.seconds));
      setPhase("idle");
      return;
    }
    if (quotes.kind === "failed") {
      setPhase("quotesFailed");
      return;
    }
    // These quotes now belong to the saved request; pressing "Get quotes" again makes a new one.
    savedRequestId.current = null;
    if (email) clearDraft(email); // the request is saved now; what is typed is no longer a draft
    setRestored(false);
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
        restored,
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
