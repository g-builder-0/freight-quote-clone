# Slice 11: Keep the quote draft, and book again

Status: Built, awaiting Graham's approval to commit (2026-12-05). Built by the agent from Graham's choice ("let's do 1": easier for repeat customers, no more frustration from an accidental refresh or a dropped connection). Every point marked "Assumed" is the agent's recommended default, not something Graham chose; change any of them before anything is committed.

## Goal
Two things for the shipper:
1. What they have typed into the quote form is still there after a reload, a closed tab, a crashed browser or a dropped connection.
2. A shipper who ships the same lane again can start from a past shipment: one press on My shipments fills the route, the extra services and the items, so only the pickup date needs choosing.

## In scope
- The form (both pages) is saved in the shipper's browser as they type, under their account. Reloading, reopening the site or coming back after a lost connection restores it, on the page they were on when it is safe to do so.
- A short notice tells them it was restored and offers "Start over".
- Draft rules (Assumed): kept 7 days; cleared by "Start over", by Sign out and when quotes were created from it; kept when the session simply expires, so signing back in finds it; a pickup date that has passed is blanked and the rest kept; saved data that looks wrong is ignored.
- "Book again" on each My shipments row (Assumed: every status, including cancelled and delivered): fetches that shipment's original quote request, makes it the draft with the pickup date blank, and opens page 1 with a notice naming the shipment.
- Book again copies the route and location types, liftgate and appointment, and every item (type, quantity, weight, size, description, class chosen, stackable). It does not copy contacts or special instructions (Assumed: a later slice could pre-fill those).
- Book again replaces any draft being typed (Assumed): it is something the shipper asked for, and a confirmation question would slow the repeat customer this slice is for.
- The booking list's rows gain `quote_request` (the id of the request they came from) so the screen knows what to fetch. No new endpoint.

## Out of scope
- Drafts kept on the server or shared between devices; syncing two open tabs (the last one to type wins); drafts for the booking form (contacts, instructions) and for the cancel dialog; pre-filling contacts on a repeat booking; keeping several drafts; a "saved lanes" list.
- Retrying a failed send automatically (the existing "try again" messages stay as they are).

## Worked examples
Drafted by the agent. Graham to confirm or change.
1. Dana types the pickup and delivery addresses and two items, then presses reload. The form reopens with all of it, on the page she was on, and a note says it was kept. She presses "Start over": everything is blank and the saved draft is gone.
2. Dana's connection drops while she presses "Get quotes". The existing message says the request could not be sent; the typed details are still there, in the page and in her browser. After a reload they are still there.
3. Marcus signs out on a shared office computer. His draft is removed from the browser. Dana signs in on the same computer and starts with a blank form; she never sees his addresses.
4. Dana's draft is 8 days old: it is ignored. A draft from yesterday with a pickup date of last Monday opens with the date blank and the rest filled in.
5. Dana opens My shipments, presses "Book again" on BK-000012 (Allen, TX to Chicago, IL, 2 pallets). The first page opens with both addresses, the location types and the items filled in, the pickup date empty, and the note "We copied the route and items from BK-000012. Choose a new pickup date."
6. "Book again" is pressed while the connection is down: the page says the shipment could not be copied and offers to try again; nothing changed, and Dana's draft is untouched.

## Numbered cases (each becomes a test)
1. After any edit to the form, the browser holds a draft for this account (the values and whether page 1 is done). A form with nothing typed holds none, and editing back to empty removes it.
2. Reloading page 1 or the items page restores the values. The items page is restored only when page 1 is still valid (otherwise page 1 opens with the values filled in). Opening the items page with no draft still shows the existing "details were lost" message.
3. A restored form shows "We kept the details you were typing." with a "Start over" button; "Start over" blanks the form and removes the draft. A form the shipper just typed into shows no such notice.
4. The draft belongs to an account: another account's draft is not loaded, and a different account's key is never touched. Sign out removes this account's draft. A session that expires in the middle of typing keeps it.
5. A draft older than 7 days is ignored and removed. A past pickup date is blanked; the other values stay.
6. A draft that is not valid JSON, has a different version, wrong types, an unknown option, more than 50 items or any text over 500 characters is ignored and removed, and the form starts blank without an error.
7. When the browser's storage cannot be read or written (private mode, full, blocked), the form works as it did before, with no message.
8. Creating the quotes successfully removes the draft. A failed send (request or quotes) keeps it. The quotes screen's "Edit request" and "Start a new request" behave as before ("Start a new request" also removes the draft).
9. "Book again" on a My shipments row fetches that shipment's quote request, writes it as the draft with a blank pickup date and `page1Done` false, and opens page 1 with the notice naming the booking number. Every field named under "In scope" is copied; contacts and instructions are not.
10. "Book again" while loading disables that row's button (no double request). A failed or "not found" fetch shows a message on My shipments, does not navigate and leaves the existing draft alone.
11. Book again replaces an existing draft.
12. Rows: the shipment link and the button are separate controls (a button is not inside a link), both reachable by keyboard, with an accessible name that includes the booking number; the layout works at phone width.
13. API: each booking summary has `quote_request`, the id of the request behind its quote; owners see only their own (unchanged); the OpenAPI file and `schema.d.ts` are updated.

## Definition of done
Backend suite, `ruff check .` and `ruff format --check .` pass; `npm test`, `typecheck`, `lint` and `build` pass; `docs/openapi.yaml` and `schema.d.ts` are current; the real app has been run: a typed form survives a reload and a stopped server, Sign out clears it, and Book again fills the form from a real shipment (screenshots at desktop and phone width); the README says what is stored in the browser and when it is removed.
