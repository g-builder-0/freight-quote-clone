# Slice 13: Clear contacts

Status: Built, awaiting Graham's approval to commit (2026-12-06). Graham chose this from the options offered after Slice 12 ("let's do 2"), which finishes Slice 12's rough edge: a shipper whose repeat booking has a different receiver should not have to delete six fields by hand, and old contacts should be harder to book by mistake. Every point marked "Assumed" is the agent's recommended default, not something Graham chose; change any of them before anything is committed.

## Goal
When the booking page has copied contacts from an earlier shipment, one press on **Clear contacts** empties them so the shipper can type new ones.

## In scope
- A "Clear contacts" button inside the note "Contacts copied from BK-000001. Check them before you book." It exists only while that note is shown.
- Pressing it (Assumed for each point):
  - empties all six contact fields (name, phone and email, shipper and receiver) and removes any messages beside them;
  - removes the note and the button;
  - removes the pointer to the earlier booking, so a reload or coming back from the quotes shows a blank form instead of copying again;
  - leaves Special instructions as typed;
  - moves the cursor to the Shipper name field, so a keyboard or screen-reader user can start typing at once.
- The button is a real button, reachable by Tab and pressed with Enter or Space, and its name says what it clears.
- It works at phone width.

## Out of scope
- A way to bring the contacts back after clearing (the shipper presses Book again, or retypes); clearing only some fields; clearing contacts the shipper typed themselves (there is no note then, so no button); an "undo".

## Worked examples
Drafted by the agent. Graham to confirm or change.
1. Dana presses Book again on BK-000001, picks a quote, and the booking page shows her and Marcus Bell. The receiver is different this time. She presses Clear contacts: the six fields are empty, the note is gone, and the cursor is in Shipper name. She types the new contacts and books.
2. After Clear contacts she reloads: the form is blank (the pointer is gone).
3. Dana had typed "Call before delivery" in Special instructions. Clear contacts leaves it.
4. Dana changed Marcus's phone and then presses Clear contacts: all six fields are still emptied.
5. No Book again was used: there is no note and no button.
6. The copy failed ("We could not copy the contacts..."): no button, as there is nothing to clear.

## Numbered cases (each becomes a test)
1. With copied contacts shown, a button named "Clear contacts" is inside the note. Without copied contacts, or when the copy failed, there is no such button.
2. Pressing it empties all six fields, removes the note and the button, and leaves Special instructions unchanged.
3. It also removes problems shown beside the fields (for example "Enter a name." from an earlier attempt to book).
4. It removes the pointer: a reload then shows a blank form and reads no booking. Another account's pointer is not touched.
5. It works after the shipper has edited the copied fields.
6. The cursor moves to Shipper name.
7. The button can be pressed from the keyboard (it is a `button`, in the tab order), and a booking made after clearing sends exactly what was typed afterwards.
8. Pressing it makes no request to the server.

## Definition of done
`npm test`, `typecheck`, `lint` and `build` pass; back-end checks unchanged and passing; the real app has been run (copied contacts, Clear contacts, typing new ones, booking, a reload after clearing), with screenshots at desktop and phone width; the README says what the button does.
