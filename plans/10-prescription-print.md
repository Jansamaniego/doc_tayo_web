# 10.14a: One-page prescription print

Status: **built** (2026-12-17) with the recommended answers to Q57 to Q60; see "As Built" at the end. It reworks the print of sub-phase 10.14 ([10-consultations.md](10-consultations.md), P10-52 to P10-54) before 10.15 starts, because 10.15's specimen preview reuses the same sheet.

## 1. The problem

Lourdes Navarro's draft prescription (one medicine, half letter paper, Dec 17, 2026) prints on **3 pages**. I reproduced it on 2026-12-17: I signed in as `doctor@sunrise.test` on the local dev server, opened the print page, and printed it to PDF with Chromium.

| Page | Size | What is on it |
| ---- | ---- | ------------- |
| 1 | half letter | the page's top padding, then most of the sheet |
| 2 | half letter | the end of the sheet |
| 3 | **letter** | nothing: blank space left over from the app's page layout |

Three things cause it:

1. **The sheet is too tall.** It uses screen type: 16 px text with 24 px lines, one fact per line. One medicine already needs **716 px** of a **725 px** page:

   | Part | Height |
   | ---- | ------ |
   | Header (10 lines, stacked) | 223 px |
   | Patient, Rx sign and the medicine | 276 px |
   | Footer (7 lines) | 169 px |
   | Gaps | 48 px |

   Only about 9 px is left for anything else.
2. **The app's page layout is printed around the sheet.** The page area keeps its padding (16 to 32 px at the top, up to 112 px at the bottom for the phone menu bar) and the shell's "at least one screen tall" rule. On paper that becomes the empty space at the top and the overflow at the end.
3. **The paper size is set on the sheet only.** The sheet asks for half letter, but the page around it does not. Chrome puts a page break before and after the sheet, and whatever comes after it goes on a default **letter** page. That is the blank page 3, and it is a different size.

## 2. Goals

- **One prescription = one page** whenever it fits. A typical prescription with **up to 6 medicines fits one half letter page** (the user asked for 3 to 4). Letter and A4 fit more.
- **No blank or extra pages, and no page of another size**, on any paper.
- **The doctor's and clinic's details share one band at the top.** The patient's details share one or two lines. The medicines get the space.
- **When it truly does not fit** (for example 20 medicines), it continues on more pages. Each page is a complete sheet, marked "Page 1 of 2". Nothing is ever cut off.
- **What is on screen is what prints.** The print page shows the real paper size and how many pages it will print.
- Everything the backend guide requires stays on the sheet: the generic name first, the PRC and PTR numbers, the signature area, and the draft or specimen marks.

## 3. The new layout (half letter, drawn to scale roughly)

```
┌──────────────────────────────────────────────┐
│ DRAFT – not a valid prescription             │ ← only on a draft/specimen, 1 thin line
│ Dr. Dan Doctor, MD          Sunrise Clinic   │
│ Family Medicine        Main · 12 Rizal St.   │ ← doctor left, clinic right
│ Diplomate, PAFP          +632 8123 4567 ·    │
│                          hello@sunrise.test  │
│                 Mon–Fri 9:00 AM–12:00 PM     │
│──────────────────────────────────────────────│
│ Patient  Lourdes Navarro       Dec 17, 2026  │ ← patient: 2 lines
│ Age 78 · Female · 5 Mabini St., Manila       │
│──────────────────────────────────────────────│
│ Rx                              No. RX-000123│ ← Rx sign and number on one line
│ 1. Amoxicillin 500 mg · capsule        #21   │
│    (Amoxil)                                  │
│    Sig: One capsule three times a day · 7 days│
│ 2. Paracetamol 500 mg · tablet         #10   │
│    Sig: One tablet every 6 hours if fever    │
│    …                                         │
│                                              │
│ Back in a week.                              │ ← notes, after the medicines
│                                              │ ← free space stays here
│──────────────────────────────────────────────│
│ Please bring this on      [signature image]  │
│ your next visit.          Dr. Dan Doctor, MD │ ← footer pinned to the bottom
│ Page 1 of 1               PRC No. 0000001    │
│                           PTR No. PTR-DEV-1  │
│ DRAFT – not a valid prescription             │
└──────────────────────────────────────────────┘
```

**Each medicine takes 2 or 3 lines instead of 5:**

- **Line 1:** the generic name (bold), then strength and form. The quantity sits on the right, as on a paper Rx pad.
- **Line 2:** the brand in parentheses, only if there is one. It stays below the generic name, as the backend guide says (Q59).
- **Line 3:** "Sig:" with the instructions, then the duration after a dot.

**Type on paper uses print sizes, not screen sizes** (Q57). Screen sizes stay as they are. The print sizes are new design tokens in a `print` group, like the existing `tv` group:

| Token | Size | Used for |
| ----- | ---- | -------- |
| `print-title` | 11 pt bold | the doctor's name, the clinic's name |
| `print-medicine` | 10 pt | the medicine line |
| `print-body` | 9.5 pt | patient details, instructions, notes |
| `print-small` | 8 pt | the clinic block, hours, the footer note, page numbers, the draft line |
| `print-watermark` | 28 pt | the faint mark across a draft or specimen |

The draft and specimen marks stay at the top, across the page and at the foot (P10-53), but the top and foot marks are now one thin line each.

**Page margins:** 10 mm on half letter and A5, 12 mm on letter and A4. The page's own padding is removed on paper.

**Space budget on half letter** (content area about 555 pt tall):

| Part | Approx. height |
| ---- | -------------- |
| Header band (incl. draft line) | 70 pt |
| Patient lines | 30 pt |
| Rx and number line | 20 pt |
| Footer (signature, name, PRC, PTR, page, mark) | 80 pt |
| Gaps and rules | 35 pt |
| **Left for medicines and notes** | **about 320 pt** |

A typical medicine with a brand takes about 40 pt, so 7 fit. The target is **6**, to leave room for long instructions and a 3-line header.

## 4. Decisions

| # | Decision | Why |
| - | -------- | --- |
| PP-1 | **The page around the sheet is not printed.** On paper the shell's page area loses its padding, its width limit and its minimum height (`print:` classes in the app shell). | Removes the top gap and the trailing blank page. Every future printout gains from it. |
| PP-2 | **The whole document uses the paper's page name.** CSS gives `<html>` the named page whenever a sheet is on the screen: `html:has(.print-half-letter) { page: half-letter }`, and the same for A5, letter and A4. Every page has the same size, Chrome adds no breaks around the sheet, and the page margin is 0, so Chrome has no room for its own URL and date lines. Each page box is the paper's size less 1 mm in height (so rounding never makes an empty page), and its padding is the margin. No script and no runtime style are needed. | Fixes the third page and its letter size. A `<style>` tag made at runtime would break the CSP. |
| PP-3 | **`PrintPage` becomes a real page box** (`design-system/patterns/print-page.tsx`): exactly the paper's printable width and height, with the header at the top, the body in the middle and the footer pinned to the bottom. On screen it looks like a sheet of paper with a shadow. On paper it is one page and never splits. It takes `half-letter`, `a5`, `letter` and `a4`. | The footer sits where a signature goes. The size is the same on screen and on paper, so it can be measured. |
| PP-4 | **The new layout of §3**: doctor and clinic side by side, patient on two lines, the Rx sign and the number on one line, medicines in 2 or 3 lines, footer in two columns. All print text uses the `print` tokens. | Gives the medicines the space. |
| PP-5 | **Pages are counted by measuring.** The print page first lays the parts out invisibly at the paper's exact size: header, patient lines, footer, each medicine and the notes. A plain function then splits the medicines into pages (`paginate.ts`). It waits for the fonts to load first and leaves a 3 % safety margin, because paper rendering can differ slightly from the screen. | Only the browser knows how long a line really is. The splitting rule is plain code, so it can be tested without a browser. |
| PP-6 | **When it does not fit one page** (Q58), each extra page is a complete sheet with the header, the patient, the Rx line, its medicines, the footer and the signature, plus "Page 1 of 2". Every page but the last says "Continued on the next page" under its medicines. "Page 1 of 2" is shown only when there is more than one page. The numbering continues (3., 4., …). The notes go on the last page. A medicine is never split across pages. The prescription number and the draft or specimen marks are on every page. | A pharmacist may separate the pages. Each page must still say whose prescription it is and who wrote it. |
| PP-7 | **The print page says how it will print:** "Prints on 1 page of half letter paper (5.5 × 8.5 in)." or "Prints on 2 pages of …". The preview shows every page at real size, with "Page 1 of 2" under each. On a narrow screen the pages scroll sideways inside their own box; the rest of the page does not. | You see what you will get before pressing Print. |
| PP-8 | **Nothing else changes in behaviour.** It is still one logged read when the print page opens, nothing kept afterwards, the same errors, the same button rules (P10-52, P10-63). | This is a layout change only. |

## 5. What changes in the code

| Where | Change |
| ----- | ------ |
| `src/design-system/tokens/tokens.json` (then `npm run tokens:build`) | A `print` group with the five sizes of §3. |
| `src/index.css` | The named pages get margin 0 (PP-2). `html:has(.print-<paper>)` gives the page name. The page box size and padding per paper are added. |
| `src/design-system/patterns/app-shell.tsx` | `print:p-0`, `print:pb-0`, `print:max-w-none` on the page area and `print:min-h-0` on the shell (PP-1). |
| `src/design-system/patterns/print-page.tsx` (+ spec, story) | The fixed page box with a pinned footer, and an optional `label` that names a page (PP-3). There is no hook: the CSS of PP-2 does it. |
| `src/features/prescriptions/print/SheetPage.tsx` (new) | One page of the new layout (PP-4, PP-6). |
| `src/features/prescriptions/print/PrescriptionSheet.tsx` | `PrescriptionPages` renders the pages from a split; `PrescriptionSheet` measures and renders (the specimen of 10.15 uses it). |
| `src/features/prescriptions/print/paginate.ts` (new, + spec) | The splitting rule (PP-5, PP-6). |
| `src/features/prescriptions/print/use-sheet-pages.ts` (new) | The invisible measuring and the call to `paginate` (PP-5). |
| `src/features/prescriptions/print/PrescriptionPrintPage.tsx` | The "Prints on N pages" line and the preview (PP-7). |
| `tests/e2e/prescription-print.spec.ts` (new) | Real Chromium PDF page counts (§6). |

10.15's specimen preview uses the same sheet, so it gets the new layout for free.

## 6. Tests (written first)

**Unit and component (Vitest, jsdom):**

- `paginate.spec.ts`:
  - everything fits, so one page;
  - one medicine more than fits, so two pages, and the split falls between medicines;
  - the notes go with the last page, and move to a new page when they don't fit;
  - a medicine taller than a whole page gets a page of its own and is never dropped;
  - 30 medicines;
  - the 3 % safety margin;
  - the header, patient and footer heights are taken off every page.
- `PrescriptionSheet.spec.tsx` (axe):
  - the new rows: doctor and clinic in one band, patient on two lines, the medicine lines (generic first, brand below, quantity, "Sig:");
  - every field of the backend guide's layout table is still there, and `null` lines are left out;
  - with a given split: "Page 1 of 2", "Continued on the next page", numbering carried over, notes only on the last page;
  - the number, the signature and the draft or specimen mark on every page.
- `print-page.spec.tsx` (axe):
  - the page box per paper;
  - the header, body and footer slots, each left out when not given;
  - the page label.
- `app-shell.spec.tsx`: the page area carries the print classes of PP-1.
- `PrescriptionPrintPage.spec.tsx`: the "Prints on 1 page / 2 pages" line and the preview pages.

jsdom cannot lay out text, so these specs give `paginate` the heights directly. The measuring itself is checked in Chromium.

**End to end (real Chromium and the real API), `tests/e2e/prescription-print.spec.ts`:** in a clinic the spec creates, the doctor writes prescriptions, the spec sets the paper through the template endpoint, opens the print page and prints to PDF (`page.pdf({ preferCSSPageSize: true })`). It checks:

- the number of pages, and that **every page has the paper's size**;
- **1 page** for 1, 4 and 6 typical medicines on half letter, A5, letter and A4. The heavy sample has 1 header line, 2 hours lines, an embedded signature, notes, and a brand on every medicine;
- **more pages** for 20 medicines, with "Page 1 of N" on each;
- no CSP violation, and axe on the screen view.

**By hand, before calling it done:** print Lourdes Navarro's draft and Angela Reyes's `RX-000001` from Chrome. Each should be one half letter page with no blank page, the doctor and clinic on one band, and a small top gap. Screenshots of both go in the As Built.

## 7. Acceptance

- Lourdes Navarro's one-medicine draft prints on **1 page**, half letter, with no blank or letter-size page.
- Up to 6 typical medicines print on 1 page on every paper; more never cut anything off.
- All of §6 passes, plus lint, format check, typecheck, `tokens:check`, `api:check`, `i18n:extract` and `build`.
- `plans/10-consultations.md` (P10-53, P10-54, the 10.14 As Built), `plan.md` and this plan's As Built describe the code as it is.

## 8. Open questions

Decided 2026-12-17: the recommended answer to each, which is what was built.

- **Q57: Text size on paper.** Recommended: **9.5 pt** for most text, 10 pt for medicines, 11 pt for names, 8 pt for small print, on every paper. That is the size of printed Rx pads and still easy to read. Alternative: larger type on letter and A4 (fewer medicines per page there).
- **Q58: When it does not fit one page.** Recommended: **more pages, each a complete sheet** with the doctor, patient and signature, "Page 1 of 2" (PP-6). Alternatives: shrink the text until it fits (it gets hard to read past a point), or refuse to print over one page and ask for bigger paper.
- **Q59: Where the brand goes.** Recommended: **below the generic name**, as the backend guide says. It costs one line per branded medicine. Alternative: on the same line, "Amoxicillin (Amoxil) 500 mg", which saves the line. Which format a pharmacy expects is part of the open legal question Q15b in `plan.md`.
- **Q60: The preview.** Recommended: **show the real paper size** with the page count (PP-7). Alternative: keep the flowing screen view, which does not show where pages break.

## 9. Not in this plan

- Changing what the API sends, or the template settings (10.15).
- A PDF file (Q50 stays: the browser's print dialog).
- Printing the consultation note (Q40).
- Safari: the named page rules should work, but this plan checks Chromium only; Firefox and WebKit are checked later in Docker.

## 10. As Built (2026-12-17)

Built as planned, with these differences:

- **No `usePrintPaper` hook** (PP-2). CSS `html:has(.print-<paper>) { page: <paper> }` does the same with no script, and cannot be left behind when the page closes.
- **The page box is 1 mm shorter than the paper** and carries the margin as padding. The `@page` margin is 0.
- **"Page n of N" is shown only when N is more than 1.** Each page is then a `role="group"` named "Page n of N".
- **Measuring** (`use-sheet-pages.ts`): two hidden pages of the real paper size hold the whole prescription, one as a single page and one with the page number and "Continued" line. The first is used if everything fits, otherwise the second gives the room per page. It measures again when the fonts are ready. Without a layout (jsdom) the hidden pages are dropped and the prescription is one page.
- **Files:** `SheetPage.tsx` (one page), `PrescriptionSheet.tsx` (`PrescriptionPages`, `PrescriptionSheet`), `paginate.ts`, `use-sheet-pages.ts`, `PrescriptionPrintPage.tsx` (an inner `PrintView` that measures), `print-page.tsx`, `app-shell.tsx`, `index.css`, `tokens.json` and `generate.ts` (the `print` group, `--text-print-*`, `printText`), the specs, `tests/e2e/prescription-print.spec.ts` and `tests/e2e/fixtures/prescription-document.ts`.

Measured in Chromium against the local API (2026-12-17): Lourdes Navarro's draft (one medicine, half letter) prints on **1 page of 396 × 612 pt** (before: 3 pages). The sheet is 812 px tall at 96 dpi; the header is 88 px and the footer 54 px (before: 223 and 169 px).

Verified: the new specs failed first for the expected reasons; 176 Vitest files, 2707 specs pass (New York), and a Manila pass over `src/lib`, `src/test`, `src/api`, the clinical features and `src/design-system/patterns` (87 files, 1253 specs); lint, format check, typecheck, `api:check`, `tokens:check` and `i18n:extract` pass; `build` passes. `size` still fails as before: startup JavaScript 261.8 kB gzip (261.6 before).

How many medicines fit one page (Chromium, the sample of the e2e spec: a heavy header, a brand on every medicine, an embedded signature, notes):

| Paper | Sig on one line | Sig on two lines |
| ----- | --------------- | ---------------- |
| Half letter | 7 | 5 |
| A5 | 7 | 5 |
| Letter | 10 | 10 or more |
| A4 | 12 | 12 or more |

Twenty medicines on half letter print on 3 pages (7, 7 and 6) with nothing cut off. The sweep stopped at 10 (letter) and 12 (A4), so those two are "at least".

**A bug found by the Chromium run and fixed:** the page body was a flex child with `min-height: auto`, so in a long prescription it grew with its content, the measured room was too big and 19 of 20 medicines landed on page 1, past the bottom of the page. `PrintPage`'s body now has `min-h-0` (spec added), and the e2e spec checks that no page holds more than its box.

Also found by the e2e run: axe refused the faint DRAFT mark across the page as low-contrast text. It is now drawn by CSS (`after:content-[attr(data-mark)]`) from a `data-mark` attribute, as decoration; the same words are in text at the top and the foot of the page.

The e2e spec ran in Chromium against the local dev API and dev server (not the preview build the config starts): the four specs passed. The API limits sign-ins, and each run signs in several times, so a spec run right after another can fail at sign-in with "Too many attempts"; wait 15 minutes.

Not verified: Firefox, WebKit, a real printer, and Angela Reyes's `RX-000001` with its embedded signature on paper (the seeded signed prescription did print on 1 page of the right size in the e2e spec).

### Lines that wrapped in the wrong place (2026-12-17)

**Found:** on a real clinic's sheet (half letter), a line of opening hours broke inside a time. "PM" sat alone on the next line, or a range was split after its dash.

**Fix** (`SheetPage.tsx`, `HoursLine`): each line of hours is cut into pieces before every number, so each day range and each time range is one piece ("Mon–Fri", "9:00 AM–12:00 PM,", "1:00 PM–5:00 PM"). A piece does not wrap, so the line breaks only between pieces. The text is printed as the API gives it. A piece longer than 24 characters may still wrap, so an unusual line can never run off the page. A line with no number prints as before. The clinic's phone number does not wrap either.

**Tests:** `PrescriptionSheet.spec.tsx` checks the pieces and that the phone does not wrap (failed first: no pieces). Two checks there now find an hours line by its whole text, because the line is made of pieces.

**Measured in Chromium** (dev server, the print request answered with a made-up document carrying the clinic's real header): on half letter and A5, "Mon–Fri 9:00 AM–12:00 PM, 1:00 PM–5:00 PM" prints on two lines, broken after "12:00 PM,". "Sat 9:00 AM–12:00 PM" prints on one line. No piece was split and nothing ran past the column, on screen or with print media. On letter, each line fits on one line.

Not verified: Firefox, WebKit and a real printer.

**The clinic address, the same day:** it broke wherever the column ran out ("377 Milaflor Road, Subd., Balagtas," then "Bulacan 3016"). Now it is cut after each comma, each part stays whole, and its lines are balanced (`text-wrap: balance`), so neither line is much shorter than the other. The hours and the address share one line component (`PiecedLine` in `SheetPage.tsx`). Measured in Chromium with print media: half letter and A5 print "377 Milaflor Road, Subd.," and "Balagtas, Bulacan 3016"; letter prints it on one line. `PrescriptionSheet.spec.tsx` checks the parts and the balance class (failed first), and finds the address line by its whole text. Not verified: Firefox and WebKit (both support `text-wrap: balance` in current versions; an older browser simply does not balance).

**The branch name, the same day:** it had a line of its own under the clinic name. It now sits on the clinic name's line, in the normal weight: "**Samaniego Clinic** · Balagtas". The line may break before the dot, never between the dot and the name; the dot is hidden from screen readers. The API always sends `branchName`. `PrescriptionSheet.spec.tsx` checks that both names share one line and the branch is not bold (failed first). Not verified in a browser: the dev server was not running when this was made.
