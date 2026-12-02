# Slice 6: visual refresh (spec)

Status: BUILT (2026-12-01). Written by the agent from Graham's request ("enhance the appearance of the site to make it more appealing to customers") and the hiring manager's feedback from the 2026-11-30 call (more visual appeal; the "?" pop-up should open next to its icon). Graham can overrule any choice below through its decision row.

## Goal
The site looks like a product a shipper would trust and enjoy using, not a bare form, without changing what any screen does. Style A (trade desk) stays as the base (Graham's choice on 2026-11-25); this slice makes it warmer and more polished.

## Rules
- Behavior does not change. No API change, no new text content except a small brand mark. Every existing front-end test passes unchanged except where a test asserted something this slice deliberately changes (listed for Graham).
- The "?" pop-up opens directly under its own icon (not in the middle of the page), stays fully on screen at phone and desktop widths, and keeps its behavior: opens from mouse or keyboard, closes with Escape or Close, focus returns to the icon.
- Look: a soft blue-grey page background with white cards (rounded, a light shadow); a header with a small logo mark (a box on a truck, drawn as SVG, original) and the site name; larger page headings; buttons with hover and pressed states; clearer focus rings; quote cards that lift on hover; timeline steps shown as dots on a line; form fields with a visible blue focus border.
- Accessibility does not get worse: every text and control color keeps at least 4.5:1 contrast (the existing palette is reused; new colors are checked), focus is always visible, nothing relies on color alone, and the layout works at 390 px and at desktop widths.
- No new dependencies, fonts or images are downloaded; the logo is inline SVG.

## Cases (each is checked by a test or by a screenshot)
1. The help pop-up is positioned relative to its icon (it is inside the icon's wrapper and not fixed to the page), and at 390 px and 1100 px it stays inside the viewport. Checked by a test of the markup and by measured positions in the real app.
2. The pop-up still opens and closes by mouse and keyboard and returns focus (the existing `HelpPopup` tests).
3. The header shows the logo mark and the name; the mark is hidden from screen readers (`aria-hidden`) so the page reads the same as before.
4. The timeline marks each reached step with a filled dot and each unreached step with an empty one; the current step stays marked with `aria-current="step"`.
5. Every text/background pair used is checked with the WCAG contrast formula; none is below 4.5:1 (3:1 for large text and control borders).
6. Screenshots of all four screens, the pop-up, the dialog and the documents at phone and desktop widths, before and after.
7. The bill of lading and the labels do not change on screen or in print (they are paper documents).
8. All existing back-end and front-end suites, oxlint, tsc and the build pass.

## Built
Six new tests (cases 1, 3, 4); contrast of every new pair checked (lowest 6.43:1, white on the blue button); pop-up positions measured in the real app at 390 px and 1100 px (8 px under the icon, inside the screen); before and after screenshots at phone and desktop widths are in `docs/screenshots/slice6_*.png`. Printed documents unchanged (the bill of lading and labels get a white background so they stay paper-like on the tinted page).
After review by Graham (2026-12-02), the timeline shows a step's location and note each on their own line, so a city and state never wrap across lines on a phone.

## Out of scope
New features or screens, dark mode, animations beyond hover and focus, custom fonts, a step-progress bar, rewording of any screen text, and changes to the printed documents.
