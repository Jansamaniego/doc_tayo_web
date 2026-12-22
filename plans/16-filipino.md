# Phase 16: Filipino language release

Status: **approved** (2026-12-22) with the recommended answers to Q77 to Q84 (§8). **16.0 to 16.4 built; Filipino released, then withdrawn the same day** (2026-12-22, see "As Built" at the end). The product owner changed Q4a: Claude translated and the product owner approved the release, then, reading it, withdrew Filipino: the app shows English only and no switcher until the translation is reviewed by clinic staff. 16.5 waits for D-25.

Master plan: `plan.md` §5.6.1 (languages, decided: Q4, Q4a), §12 D-25, §15.2 Q4a.

## Goal and limits

- People who use DocTayo can work in Filipino: every screen, message, date and number the app itself writes.
- **No unapproved translation ever reaches a user** (Q4a). A message is shown in Filipino only after its translation is recorded as approved in `src/i18n/review/fil.json`; `npm run i18n:check` fails a released language otherwise. For the first release Claude translated and the product owner approved (Q4a, as changed on 2026-12-22); a review by pilot-clinic staff who speak Filipino is still recommended and goes through the same steps.
- English stays the default and the source language. The English catalogue stays the only one in the startup JavaScript.
- Out of scope:
  - What people type (patient names, notes, medicines, diagnoses): shown as typed.
  - Text the API writes (emails, the prescription PDF, an unknown error's `message`): the backend's work, D-25.
  - The patient portal (Phase 14) and the TV display's route (it arrives with the queue, Phase 11). The TV part of this plan is the per-display setting only, built when the route exists.

## 1. What the app has today (checked 2026-12-22)

| Part | Today |
| --- | --- |
| Lingui | `lingui.config.ts`: locales `en` and `pseudo`, `fallbackLocales: { pseudo: 'en' }`, PO files in `src/i18n/locales/`. 1,470 messages. |
| Loading | `src/i18n/index.ts`: `en` loaded at startup; `activateLocale()` fetches `pseudo` lazily. `Locale = 'en' \| 'pseudo'`. |
| Storybook | A Language toolbar (English, Pseudo). |
| Dates and numbers | `'en-PH'` is written in about 12 places: `src/lib/datetime/` (`index.ts` `LOCALE`, `plain-date.ts`, `partial-date.ts`, `wall-time.ts`), `money.ts`, `text-fields.tsx` (amount), `date-fields.tsx` (month and day names; `en-US` for the day buttons), `ReportsPage.tsx` (percent), `CopyHoursDialog.tsx` (list). |
| Date picker | `react-day-picker` with its default English captions and weekday names; only the day-button label is ours. |
| Page language | `index.html` has `<html lang="en">`, never changed. |
| Device preferences | `src/lib/preferences.ts` (`sharedComputer`, `lastBranchId`, `sidebarCollapsed`). No language. |
| Error text | Our own catalogue by `error.code` (`src/api/error-messages.ts`), so it translates. The API's `message` is shown only for a code the app does not know: it stays English. |
| Contract | `docs/openapi.json` has no `language` or `locale` field: D-25 is not delivered. |
| Budget | Startup JavaScript 168.4 of 170 kB. |

## 2. Decisions (from the master plan and our rules)

- Filipino (`fil`) is a lazy catalogue, like `pseudo`: it never joins the startup JavaScript.
- A missing or unreviewed Filipino message **falls back to English at run time** (`fallbackLocales: { fil: 'en' }`), never to a message id. CI blocks a release with any (§4.2), so the fallback is a safety net, not a plan.
- The language is chosen by the person, never guessed from the address. Until D-25 it is stored on the device (`preferences.ts`); it is not personal data.
- `<html lang>` follows the active language, so screen readers pronounce it as Filipino.
- One place says which locale the `Intl` formatters use. The time zone stays an explicit argument, as now.
- Brand names are not translated. A glossary (§4.1) says which clinic and medical terms stay in English.

## 3. Sub-phases

Each sub-phase starts with its specs, seen failing (CLAUDE.md "Tests first").

### 16.0 Foundations (code only, no Filipino text shown) (built 2026-12-22)

- Add `fil` to `lingui.config.ts` and `Locale`; `activateLocale('fil')` fetches its catalogue on first use.
- A `language` device preference (`'en' | 'fil'`, default `'en'`), read at boot. When it is `fil`, the first screen waits for the catalogue, with the existing boot screen (Q81).
- `document.documentElement.lang` follows the active language (`en`, `fil`).
- **One formatting locale:** `src/i18n/locale.ts` gives the `Intl` locale of the active language (`intlLocale()`: `en-PH`, `fil-PH`) and `perLocale()`, which builds a formatter once per language. Every formatter listed in §1 uses one of them. A lint rule bans a locale written in place (`'en-PH'`, `'en-US'`, or any literal passed to `new Intl.…`) outside that module.
- The date picker's captions, weekday names, arrow labels and `lang` come from our formatters and messages (react-day-picker `formatters`, `labels`, `lang`), not its English defaults. date-fns has no Filipino locale (checked in 16.0).
- **Released languages:** a constant `RELEASED_LOCALES` (`['en']` until 16.4). The switcher of 16.1 offers only released languages, so 16.0 to 16.3 can merge without showing Filipino to anyone.

Tests first:

- `i18n.spec`: `fil` is not in the startup bundle; `activateLocale('fil')` loads it; a missing `fil` message shows English, never an id; `<html lang>` changes.
- `preferences.spec`: `language` default, a bad stored value reads as `'en'`.
- `src/lib/datetime/*.spec`, `money.spec` and the formatter specs: the same values under `fil-PH` (to compare with the agreed formats, Q80); still under America/New_York and Asia/Manila.
- `date-fields.spec`: month and weekday names follow the language.
- `scripts/eslint-rules.spec.ts`: the locale-literal rule.
- `npm run size`: startup still at or under 170 kB.

### 16.1 The language switcher (built 2026-12-22)

- **Sign-in pages:** a "Language · Wika" select under the form of every page in the sign-in frame (`AuthPage`: sign in, forgot and reset password, the email links, the clinic picker). Each language is named in itself (English, Filipino) and marked with its `lang`, so someone who reads no English can find it.
- **User menu:** the same choice as a radio group; it switches at once, no reload, and keeps what is on screen and typed.
- **TV display:** a per-display setting stored on that display, built with the TV route (Phase 11). Not built; listed here so it is not forgotten.
- **Public prescription page `/rx/$token`:** the same select under the prescription, left off the printout (Q83).
- Hidden while `RELEASED_LOCALES` has one language.

Tests first: the switcher specs (shown or not, switching keeps typed input, focus stays on the control, axe); the sign-in frame, the public page and the user menu specs; the router spec (switching from the user menu keeps the page). The e2e that switches to Filipino moved to 16.4 (see As Built).

### 16.2 The translation workflow and the CI check (built 2026-12-22)

- `src/i18n/locales/fil.po` is filled by the translator; `npm run i18n:extract` keeps it in step with English.
- **Review record:** `src/i18n/review/fil.json` holds, for each reviewed message, a hash of its English source and its Filipino text. A changed English message or a changed translation makes the record stale, so it needs review again. (A PO flag would be simpler; this works with any PO editor and survives re-extraction. Q79.)
- **The reviewer's spreadsheet:** `npm run i18n:review -- export fil review.csv` lists what needs a review (id, English, Filipino, an empty "approved" column); `npm run i18n:review -- record fil review.csv` records the rows marked `yes`, skipping any whose English or Filipino changed since the sheet was made.
- **`npm run i18n:check`** (already in CI: it also re-extracts and fails if the catalogues are out of date) checks each translated catalogue:
  - every message has a translation;
  - every translation has a current review record;
  - placeholders, plural branches and tags match the English (`{name}`, `{count, plural, …}`, `<0>…</0>`);
  - no translation equals the message id.
  A released language fails on any of these. A language not yet released reports the counts and passes, so work in progress can merge, except that a broken translation (placeholder, plural, tag, id, or not parsing) fails even then.
- The glossary (§4.1) lives next to the catalogue, `src/i18n/glossary-fil.md`.

Tests first: `scripts/translation-check.spec.ts` with small fixture catalogues (complete, missing, stale review, a broken placeholder, a broken plural, a released language failing, an unreleased one passing, the review sheet out and back).

### 16.3 Translation and review (built 2026-12-22)

- The translator fills `fil.po` through a spreadsheet (`npm run i18n:translate -- export|import fil <file.csv>`), using the glossary. The reviewer reads the messages in the running app (a Storybook with the Filipino toolbar, and a staging build) and records the review. For the first release: Claude translated, the product owner approved (Q4a).
- Order: sign-in and errors first, then the screens a receptionist uses all day (Home, Appointments, Patients), then the rest. The sheet gives each message its batch (1, 2, 3).
- Health, consent and error text get a second read by the reviewer (Q4a); the sheet marks them. A clinic staff review should start with these.
- Layout check in Filipino: the app's pages at 360 px and 1280 px (see As Built); the "no orphaned AM/PM, date or unit" rule of plans/17 §8 still holds.

Gate: `i18n:check` passes for `fil` as if released.

### 16.4 Release (built 2026-12-22, withdrawn the same day)

- `RELEASED_LOCALES = ['en', 'fil']`: the switcher appears. **Withdrawn:** back to `['en']` until the translation is reviewed (see As Built).
- A Filipino e2e smoke on Chromium, Firefox and WebKit (`tests/e2e/language.spec.ts`): the choice on the sign-in page, sign in, Home, the day list and its date picker, a patient, a form error, and back to English from the user menu.
- Release note for clinics (not written yet: the product owner's).

### 16.5 The language follows the person (needs D-25)

- When `GET /me` has `language`: it wins over the device; the switcher saves it with `PATCH /me`; the device value stays only for the sign-in page.
- Emails and the prescription PDF follow it on the backend's side.
- Until D-25: the device keeps the choice and emails stay English.

## 4. Content

### 4.1 Glossary (`src/i18n/glossary-fil.md`, filled in 16.3)

- Which terms stay English (Q78): the words Philippine clinic staff say in English (appointment, walk-in, check in, branch, staff, allergy, diagnosis, vital signs, the SOAP headings and more), besides names, drug names, units and codes.
- One Filipino word per clinic term (appointment, consultation, walk-in, prescription, branch, practitioner, check in, no-show, sign, void).
- The voice of plans/17 §5.1 (warm, short, say what to do next), and the form of address (Q82: `mo` to staff, `po` and `kayo` to patients).

### 4.2 What CI blocks

A released language with a missing, unreviewed or stale message, or a broken placeholder or plural. A locale literal outside `src/i18n`. A startup bundle over 170 kB.

## 5. Tests and QA

- Unit and component tests stay in English. The Filipino cases use the real catalogue (`date-fields.spec`) or the test helper that releases it.
- Pseudo-locale checks stay (they test length before Filipino exists).
- E2E stays English, plus the Filipino smoke of 16.4 (`tests/e2e/language.spec.ts`), which skips while Filipino is not released.
- Manual: a screen reader pass in Filipino on Home, Appointments, Patient record and Login (pronunciation follows `lang`); 200% zoom on the longest Filipino strings.

## 6. Code layout (planned; built parts marked)

```
src/i18n/index.ts            loads the catalogues: activateLocale (built 16.0)
src/i18n/locale.ts           Locale, Language, RELEASED_LOCALES, localeToStart, intlLocale, perLocale, documentLanguage (built 16.0)
src/i18n/locales/fil.po      the Filipino catalogue (created empty in 16.0; filled by the translator)
src/i18n/review/fil.json     the review record (created empty in 16.2; written by `npm run i18n:review -- record`)
src/i18n/glossary-fil.md     the glossary, and the translation and review steps (16.2, 16.3; the Filipino column is the translator's)
src/features/language/       useLanguageChoice (the choices, `choose`) and LanguageSelect (built 16.1); the user menu's group is in the design system's UserMenu
scripts/translation-check.ts the checks and the review sheet, with its spec (16.2)
scripts/i18n-check.ts        `npm run i18n:check`'s translation part (16.2)
scripts/i18n-review.ts       `npm run i18n:review` (16.2)
scripts/translation-sheet.ts the translator's sheet: batches, second read, import checks, with its spec (16.3)
scripts/i18n-translate.ts    `npm run i18n:translate` (16.3)
```

## 7. Backend dependencies

- **D-25** (open): `language` (`en` / `fil`) on `GET /me` and `PATCH /me`, and Filipino emails. Needed for 16.5 only; 16.0 to 16.4 do not wait for it.
- **Not yet listed:** the prescription PDF in the patient's or the doctor's language (Q84). Added to D-25 if the answer is yes.

## 8. Questions (decided 2026-12-22: the product owner accepted the recommendation of each, then changed Q4a, Q78 and Q82 when asking Claude to translate)

| # | Question | Answer |
| --- | --- | --- |
| Q4a | Who translates (a native speaker) and who reviews (a pilot-clinic staff member)? | **Changed by the product owner (2026-12-22):** Claude translates, carefully, keeping in English the words people say in English; the product owner approves the release. The approvals in `review/fil.json` are that release decision, not a clinic staff review. A review by pilot-clinic staff who speak Filipino is still recommended (health, consent and error text first); their changes go through `i18n:translate` and `i18n:review`. |
| Q77 | Build 16.0 to 16.2 now, before the translator is named? | **Yes.** It is code and a workflow; nothing Filipino is shown until 16.4. |
| Q78 | Which terms stay English? | **The words Philippine clinic staff say in English** (the product owner's rule), plus brand names, drug names, units and codes. The list is in the glossary. |
| Q79 | How is a review recorded: the review file of §3 16.2, or a flag in the PO file? | **The review file**: it notices a changed English message and works with any PO editor. |
| Q80 | Filipino dates and times: what `Intl` gives for `fil-PH` (month names such as "Dis") or English month names in Filipino text? | Follow `fil-PH` unless the reviewer finds it unfamiliar to clinic staff; keep the 12-hour clock. |
| Q81 | When the device says Filipino, wait for its catalogue before the first screen, or show English and switch? | **Wait** (the boot screen is already there); switching text under a reader is worse. |
| Q82 | Form of address: "ikaw" / "mo", or "kayo" / "ninyo" (with "po")? | **`mo` / `iyong` on staff screens; `kayo` / `ninyo` with `po` in text a patient reads** (the public prescription page, the TV display, an example message to a patient). A clinic review may change it. |
| Q83 | The public prescription page `/rx/$token`: offer the switcher (stored on that device), or follow the browser language? | **The switcher**, as on sign-in; the browser language is often English on Filipino phones. |
| Q84 | Should the prescription PDF and emails follow the patient's language (a patient field) or the staff member's? | Ask the backend and a clinic; not needed for 16.0 to 16.4. |

## 9. Not in this plan

- Other Philippine languages (Cebuano, Ilocano and others): the same workflow would serve them later.
- Translating anything people type.
- Right-to-left support (not needed for these languages).

## 10. As Built

### 16.0 Foundations (2026-12-22)

What was built:

- **Languages:** `fil` in `lingui.config.ts` (`fallbackLocales: { fil: 'en', pseudo: 'en' }`) and an empty `src/i18n/locales/fil.po` (1,472 messages, none translated). `activateLocale('fil')` fetches it the first time; it is a lazy chunk of 24.5 kB (it carries the English fallback).
- **`src/i18n/locale.ts`** (no catalogue import, so `src/lib` can use it): `Locale` (`en`, `fil`, `pseudo`), `Language` (`en`, `fil`), `RELEASED_LOCALES = ['en']` (`['en', 'fil']` since 16.4), `localeToStart({ saved, released })`, `intlLocale()`, `perLocale(make)` and `documentLanguage(locale)`.
- **The page's language:** `activateLocale` sets `<html lang>` (`fil` in Filipino, `en` otherwise).
- **Boot:** `src/main.tsx` reads the `language` device preference (`src/lib/preferences.ts`) and, if it is released and not English, waits for its catalogue before the first screen (Q81). Until 16.4 a saved `fil` starts in English.
- **Formatters:** `src/lib/datetime/` (`index.ts`, `plain-date.ts`, `partial-date.ts`, `wall-time.ts`), `money.ts`, the amount field (`text-fields.tsx`), the date fields, the Reports percent and the Copy hours day list follow the active language.
- **Date picker:** month names, the caption, the weekday row, the arrow labels ("Next month", "Previous month") and the calendar's `lang` follow the language.
- **Lint:** `LOCALE_SYNTAX` in `eslint.config.js`, part of every block's rules; only `src/i18n/locale.ts` is exempt.
- **Storybook:** a "Filipino (English where not yet translated)" choice in the Language toolbar, for the review in 16.3.

Tests added (written first, seen failing for the expected reason): `src/i18n/locale.spec.ts` (new), `i18n.spec` (lazy Filipino, English fallback by id, `<html lang>`), `preferences.spec` (`language`), the Filipino cases in `datetime.spec`, `plain-date.spec`, `partial-date.spec`, `wall-time.spec` and `money.spec`, `date-fields.spec` (the calendar's words in English and in Filipino, `lang`, axe), `CopyHoursDialog.spec` (the day list), `scripts/eslint-rules.spec.ts` (the locale rule).

Deviations from the plan above:

- **The weekday row of the calendar reads "Mon", not "Mo".** react-day-picker's two-letter names come from date-fns; `Intl` has short ("Mon", "Lun") or narrow ("M") names, and narrow is ambiguous. The row is hidden from assistive technology; each day button names its weekday in full.
- **Two new English messages** for the calendar's arrows ("Next month", "Previous month"), which were react-day-picker's English "Go to the Next Month".
- **The picker's `lang`** was found while writing the spec: react-day-picker marks its root with its date-fns locale (`en-US`), which would make a screen reader read Filipino words as English.
- **The time zone check and the zone offset** (`assertTimeZone`, `formatMomentWithZone`) used `en-US`; they now use `intlLocale()`. The offset reads `GMT+8` in both languages.
- **The Storybook choice** was planned for 16.3; it came with 16.0 because it costs nothing and lets the work be seen early.
- **Boot has no unit spec** (it is top-level code in `src/main.tsx`); `localeToStart` is tested, and a manual check in Chromium found a saved `fil` starting in English with `lang="en"` and no errors.

Checks run:

- `npm test`: 210 files, 3,391 tests pass; the Manila pass (`src/lib`, `src/test`) 266.
- `lint`, `format:check`, `typecheck`, `tokens:check`, `api:check` pass; `i18n:extract` run (1,472 messages; `fil` 1,472 missing, as it should be).
- `build` passes; the startup JavaScript is 168.8 of 170 kB (+0.4 kB). Storybook builds; axe passes on all 246 stories.
- Not run: e2e (16.0 changes no screen in English except the calendar's weekday row and arrow names, covered by `date-fields.spec`).

### 16.1 The language switcher (2026-12-22)

What was built:

- **`src/features/language/`:** `useLanguageChoice()` gives the released languages, each named in itself with its `lang`, the current one, and `choose(language)`, which saves the choice on the device (`language` preference) and switches with `activateLocale` (no reload). It returns `null` while one language is released. The label "Language · Wika" and the names "English" and "Filipino" are not translated, like a brand name. `LanguageSelect` shows it as a `SelectField`.
- **Where:** under the form of every page in the sign-in frame (`AuthPage`), under the public prescription (`print:hidden`), and in the user menu as a radio group (`UserMenu` `language` prop, passed by `AuthenticatedShell`).
- **Design system:** `SelectField` options take a `lang`; `UserMenu` takes `language` (a labelled radio group with a check mark on the current one) and has a story, `UserMenuWithLanguage`.
- **Tests' helper:** `src/test/released-languages.ts` releases Filipino in a spec (`releasingLanguages` with `vi.mock`), so the switcher can be tested before 16.4.

Tests added (written first, seen failing for the expected reason): `LanguageSelect.spec` (hidden with one language; names and `lang`; switching at once keeps typed input and focus, sets `<html lang>`, saves the choice; axe), `nav-chrome.spec` (the user menu's group, checked state, `lang`, axe; absent without a choice), `AuthPage.spec` and `SharedPrescriptionPage.spec` (shown only once released; under the form; not printed), `select-fields.spec` (an option's `lang`), `routes.spec` (switching from the user menu on My account keeps the page and is remembered; seen failing without the shell's wiring).

Deviations from the plan above:

- **The switcher is on every sign-in page**, not only Sign in: they share the frame, and a person who lands on a reset or invitation link needs it as much.
- **The e2e moved to 16.4.** While Filipino is not released the switcher is not built into the app at all, so an e2e could only test a build that releases an unreviewed language. The Filipino smoke of 16.4 covers it.
- **What re-renders on a switch:** Lingui re-renders what reads it, and the router's matches are memoised, so a component that formats a date follows a switch through the page above it. Every page reads Lingui (its translated title), so its whole page follows; no date or number is formatted inside `useMemo` or `memo` today (checked). AGENTS.md now says so.
- **TV display:** not built (no TV route until Phase 11).

Checks run:

- `npm test`: 211 files, 3,403 tests pass; the Manila pass 266. `lint`, `format:check`, `typecheck`, `tokens:check` pass; `i18n:extract` run (no new messages: the switcher's words are not translated).
- `build` passes; startup JavaScript 168.8 of 170 kB (unchanged: the switcher is in lazy chunks). Storybook builds; axe passes on all 248 stories.
- Not run: e2e (nothing changes on screen while Filipino is not released).

### 16.2 The translation workflow and the CI check (2026-12-22)

What was built:

- **`scripts/translation-check.ts`:** reads a PO catalogue with `@lingui/format-po`; finds missing translations, translations never reviewed, reviews made stale by a change to the English or the Filipino (`reviewHash`: SHA-256 of both, 16 hex characters), and broken translations (a placeholder, a plural or select and its cases, or a numbered tag that differs from the English; the message id as the translation; a translation that does not parse, using `@messageformat/parser`). Word order and repeats are allowed.
- **`npm run i18n:check`:** the existing script (re-extract, fail on a diff) now also runs `scripts/i18n-check.ts`. Today it prints `fil (not released): 1472 messages, 1472 missing, 0 not reviewed, 0 changed since review, 0 broken` and passes. It already runs in CI (`.github/workflows/ci.yml`).
- **`npm run i18n:review`:** the reviewer's spreadsheet out (`export`) and back (`record`), so a clinic staff member reviews in a spreadsheet, not a code editor.
- **`src/i18n/review/fil.json`** (empty) and **`src/i18n/glossary-fil.md`**: the terms that stay English (proposed), one row per clinic term with an empty Filipino column, the voice, and the review steps.
- **`@messageformat/parser`** became a direct dev dependency (5.2.0, already installed through Lingui).

Tests added (written first; the module did not exist): `scripts/translation-check.spec.ts`, 19 cases. To show the assertions bite, the placeholder comparison and the "not reviewed" rule were broken on purpose: 10 cases failed, and passed again once restored. By hand: with Filipino released for a moment, `npm run i18n:check` failed (exit 1) and listed the missing messages; the review commands ran on the real catalogue (0 to review) and refused a wrong command.

Deviations from the plan above:

- **The check is split** into `translation-check.ts` (logic, with the spec) and `i18n-check.ts` (the command), as `openapi.ts` and `api-check.ts` are; the spec is `translation-check.spec.ts`, not `i18n-check.spec.ts`.
- **The review spreadsheet** (`npm run i18n:review`) was not in the plan. Without it the reviewer would have to edit a JSON of hashes.
- **A broken translation fails before release too**, not only counts: it would show raw text or break a screen in Storybook and staging, where the reviewer works.
- **The glossary had no Filipino in it yet** at 16.2; it was filled with the translation in 16.3.

Checks run:

- `npm test`: 212 files, 3,422 tests pass; the Manila pass 266. `lint`, `format:check`, `typecheck`, `tokens:check`, `i18n:check` pass.
- `build` passes; startup JavaScript 168.8 of 170 kB (unchanged: nothing here ships to the browser).
- Not run: e2e and Storybook (no screen changed).

### 16.3 Translation and review: the tools (2026-12-22)

When these tools were built, `fil.po` had no Filipino in it and nobody was named for Q4a; the translation itself came later the same day (next section). What was built is what makes their work easy and safe:

- **`npm run i18n:translate -- export fil translate.csv`:** every message with no translation, with its batch (1: sign-in, errors and what every screen shows; 2: Home, Appointments, Patients; 3: the rest), a "second read" mark (error messages, consultations, the clinical summary, prescriptions, the public prescription page, and any message about consent), Lingui's notes on its placeholders, and the files that use it. On today's catalogue: 1,472 messages, roughly 285 / 269 / 918 per batch and roughly 575 marked for a second read (counted with a quick script; a few rows may be off).
- **`npm run i18n:translate -- import fil translate.csv`:** writes the filled "filipino" column into `fil.po` with Lingui's own PO writer (unchanged output when nothing is filled, so `lingui extract` and CI's drift check stay clean). It skips a row whose English changed since the sheet was made, and refuses (with the reason, exit 1) one that loses a placeholder, plural or tag.
- **`scripts/translation-sheet.ts`** (`batchOf`, `needsSecondRead`, `translationSheet`, `applyTranslations`); `parseCatalogue` now also returns each message's files and notes.
- **The glossary** now has the translator's steps beside the reviewer's.

Tests added (written first, seen failing): `scripts/translation-sheet.spec.ts` (11 cases: batches, second read, the sheet, import, skip, refuse, replace) and the extended `parseCatalogue` case. Breaking the batch order and the second-read rule on purpose failed 3 cases. By hand on the real catalogue: an import of the unfilled sheet left `fil.po` byte for byte the same; a test row was written, a row with a lost plural was refused (exit 1), `i18n:check` then counted "1 not reviewed", and `lingui extract` kept the file as written; `fil.po` was then restored.

Deviations from the plan above:

- **The translator works in a spreadsheet**, as the reviewer does, not in a PO editor (one may still be used: the sheet is optional).
- **The layout check in Filipino** waits for the Filipino text; the pseudo-locale and the 40% stretch in Storybook still stand in for it.

Checks run: `npm test` 213 files, 3,433 tests pass; `lint`, `format:check`, `typecheck`, `i18n:check` pass. Not run: build, size, Storybook, e2e (nothing here reaches the browser).


### 16.3 The translation, and 16.4 the release (2026-12-22)

**Who translated, and who approved (Q4a changed).** The product owner asked Claude (an AI assistant) to translate every message itself, "very carefully", keeping in English the words that are naturally spoken that way in the Philippines, and then to release Filipino. So:

- Claude translated all 1,472 messages by hand, in order of the source files, using the conventions now in `src/i18n/glossary-fil.md` (the terms that stay English, one Filipino word per term, `mo` to staff and `po` to patients).
- The 1,472 approvals in `src/i18n/review/fil.json` are recorded as **the product owner's decision to release**, made with `npm run i18n:review -- export|record`. They are **not** a review by clinic staff, and no native speaker has read the translation yet.
- **Still recommended:** a review by pilot-clinic staff who speak Filipino, health, consent and error text first (the sheet's "second read" rows). Their corrections go in with `npm run i18n:translate -- import` and are approved again with `i18n:review`.

What was built:

- **`src/i18n/locales/fil.po`:** 1,472 of 1,472 messages translated; the import refused none (every placeholder, both plural cases, every tag kept). `lingui extract` leaves the file as written.
- **Consistency pass:** a script compared each translation with its English (end punctuation, curly quotes, double spaces, untranslated text) and listed every use of the key terms; one inconsistency was fixed (signature: `pirma` everywhere, not `lagda`; save, not store; sign by hand: `mano-mano`).
- **`src/i18n/glossary-fil.md`:** filled (terms that stay English, the Filipino term table, the form of address).
- **Release:** `RELEASED_LOCALES = ['en', 'fil']` in `src/i18n/locale.ts`: the switcher shows on every sign-in page, the public prescription page and the user menu. `npm run i18n:check` prints `fil (released): 1472 messages, 0 missing, 0 not reviewed, 0 changed since review, 0 broken`.
- **From now on** a new or changed English message fails `i18n:check` until its Filipino is written and approved (AGENTS.md says so).

**Proofread on screen** (the production build against the real API on a throwaway database, Chromium): every page of the owner and the doctor (Home, the day and week lists, booking, an appointment, patients, a patient, the patient form, consultations, a consultation, its prescription, practitioners, a practitioner, the weekly schedule, prescription settings, services, branches, staff, invitations, reports, audit log, My account) and the public pages (sign in, forgot password, the public prescription and its error) at 360 px and 1280 px. No page scrolls sideways and no text is clipped. The few buttons that wrap ("I-check in" in the day list at 1280 px, the clinical summary's "Ipakita ang mga kondisyon, gamot at kasaysayan" at 360 px) wrap in English too, and the day list's actions column is cut off at 1280 px in English too: a layout issue of the table, not of the translation, left for its own change.

Tests added or changed (written first, seen failing for the expected reason):

- `src/i18n/locale.spec.ts`: expects `['en', 'fil']` (failed against `['en']`).
- `tests/e2e/language.spec.ts` (new): the choice on the sign-in page, signing in, Home, the day list and its date picker (a Filipino month), a patient (the age in Filipino), a form error, and back to English from the user menu, keeping the page and the typed input, and after a reload; axe and CSP on each page. Against a build without Filipino released it failed at the language choice.
- `date-fields.spec` ("names the months, the weekdays and the days in Filipino"): it found the controls by their English labels, which the catalogue now translates; it now finds them by their Filipino labels and also checks the translated month arrows.

Deviations from the plan above:

- **Q4a:** Claude translated and the product owner approved, instead of a native speaker and a pilot-clinic reviewer (the product owner's decision; see above).
- **The layout check** was done on the app's pages with a script and screenshots, not with Storybook and the e2e overflow checks (Storybook shows the design system, not the pages, where most text is).
- **The e2e smoke skips the `mobile` project** (the three desktop browsers cover it; the nurse can sign in only 5 times in 15 minutes).
- **Release note for clinics:** not written (the product owner's).

Checks run:

- `npm test`: 213 files, 3,433 tests pass; the Manila pass 266. `lint`, `format:check`, `typecheck` pass; `i18n:check` passes with Filipino released.
- `build` passes; startup JavaScript 168.8 of 170 kB (unchanged); the Filipino catalogue is a lazy chunk of 25.3 kB. Storybook builds.
- E2E on Chromium against the real API (a throwaway database): 169 pass, `language.spec` among them; one fails, the nurse's "opens an unsigned consultation", which failed before Phase 16 too (plans/17-ui-revamp.md As Built).
- **Not verified:** Firefox and WebKit. On this machine WebKit cannot start (missing system libraries) and Firefox crashes while loading pages in English as well, so the smoke ran on Chromium only. CI runs all three.

### 16.4 withdrawn (2026-12-22)

After reading the translation in the app, the product owner found it unnatural ("so funny") and asked to hide the language choice and show English only. So:

- `RELEASED_LOCALES` is `['en']` again: no switcher on the sign-in pages, the public prescription page or the user menu, and a device that saved `fil` starts in English (`localeToStart`).
- **Kept:** the translated `fil.po`, the approvals in `review/fil.json`, the glossary and the tools, so a review by clinic staff who speak Filipino can correct it and release it again by putting `'fil'` back in the list. The approvals were the product owner's release decision; a reviewer should treat every row as unreviewed.
- `npm run i18n:check` passes with `fil (not released)`; new messages no longer need Filipino before CI passes.
- `tests/e2e/language.spec.ts` stays and skips while Filipino is not released.

Tests: `src/i18n/locale.spec.ts` expects `['en']` again (seen failing against `['en', 'fil']`). Checks run: `npm test` 213 files, 3,433 tests pass; `lint`, `typecheck`, `format:check`, `i18n:check` pass; `language.spec` skips on Chromium.
