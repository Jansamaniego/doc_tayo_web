# Phase 16: Filipino language release

Status: **approved** (2026-12-22) with the recommended answers to Q77 to Q84 (§8). Nothing here is built. 16.0 to 16.2 may start now; 16.3 waits for Q4a, 16.5 for D-25.

Master plan: `plan.md` §5.6.1 (languages, decided: Q4, Q4a), §12 D-25, §15.2 Q4a.

## Goal and limits

- People who use DocTayo can work in Filipino: every screen, message, date and number the app itself writes.
- **No unreviewed machine translation ever reaches a user** (Q4a). A message is shown in Filipino only after a native speaker translated it and a pilot-clinic staff member reviewed it. Until then the app shows English for it.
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

### 16.0 Foundations (code only, no Filipino text shown)

- Add `fil` to `lingui.config.ts` and `Locale`; `activateLocale('fil')` fetches its catalogue on first use.
- A `language` device preference (`'en' | 'fil'`, default `'en'`), read at boot. When it is `fil`, the first screen waits for the catalogue, with the existing boot screen (Q81).
- `document.documentElement.lang` follows the active language (`en`, `fil`).
- **One formatting locale:** `src/i18n` exports the `Intl` locale of the active language (`en-PH`, `fil-PH`). Every formatter listed in §1 reads it, and caches one formatter per locale. A lint rule bans a locale string literal (`'en-PH'`, `'en-US'`, `'fil-PH'`) outside that module.
- The date picker's captions and weekday names come from our `Intl` formatters (react-day-picker `formatters`), not its English default. date-fns has no Filipino locale (to verify in 16.0).
- **Released languages:** a constant `RELEASED_LOCALES` (`['en']` until 16.4). The switcher of 16.1 offers only released languages, so 16.0 to 16.3 can merge without showing Filipino to anyone.

Tests first:

- `i18n.spec`: `fil` is not in the startup bundle; `activateLocale('fil')` loads it; a missing `fil` message shows English, never an id; `<html lang>` changes.
- `preferences.spec`: `language` default, a bad stored value reads as `'en'`.
- `src/lib/datetime/*.spec`, `money.spec` and the formatter specs: the same values under `fil-PH` (to compare with the agreed formats, Q80); still under America/New_York and Asia/Manila.
- `date-fields.spec`: month and weekday names follow the language.
- `scripts/eslint-rules.spec.ts`: the locale-literal rule.
- `npm run size`: startup still at or under 170 kB.

### 16.1 The language switcher

- **Sign-in page:** a "Language / Wika" control under the form (each language named in itself: English, Filipino), so someone who reads no English can find it.
- **User menu:** the same choice; it switches at once, no reload, and keeps what is on screen and typed.
- **TV display:** a per-display setting stored on that display, built with the TV route (Phase 11). Listed here so it is not forgotten.
- **Public prescription page `/rx/$token`:** Q83.
- Hidden while `RELEASED_LOCALES` has one language.

Tests first: the switcher specs (shown or not, switching keeps typed input, focus stays on the control, axe); `login` and `AuthenticatedShell` specs; an e2e that switches to Filipino on the sign-in page, signs in, and finds the Filipino Home heading (with a test catalogue, §5).

### 16.2 The translation workflow and the CI check

- `src/i18n/locales/fil.po` is filled by the translator; `npm run i18n:extract` keeps it in step with English.
- **Review record:** `src/i18n/review/fil.json` holds, for each reviewed message, a hash of its English source and its Filipino text. A changed English message or a changed translation makes the record stale, so it needs review again. (A PO flag would be simpler; this works with any PO editor and survives re-extraction. Q79.)
- **`npm run i18n:check`** (in CI, failing the build) for each language in `RELEASED_LOCALES`:
  - every message has a translation;
  - every translation has a current review record;
  - placeholders, plural branches and tags match the English (`{name}`, `{count, plural, …}`, `<0>…</0>`);
  - no translation equals the message id.
  For a language not yet released it reports the counts and passes, so work in progress can merge.
- The glossary (§4.1) lives next to the catalogue, `src/i18n/glossary-fil.md`.

Tests first: `scripts/i18n-check.spec.ts` with small fixture catalogues (complete, missing, stale review, a broken placeholder, a broken plural, a released language failing, an unreleased one passing).

### 16.3 Translation and review (people, not code)

- The translator fills `fil.po`, using the glossary. The reviewer reads every message in the running app (a Storybook with the Filipino toolbar, and a staging build) and records the review.
- Order: sign-in and errors first, then the screens a receptionist uses all day (Home, Appointments, Patients), then the rest.
- Health, consent and error text get a second read by the reviewer (Q4a).
- Layout check in Filipino: Storybook and the e2e overflow checks at 320 px and 1280 px; the "no orphaned AM/PM, date or unit" rule of plans/17 §8 still holds.

Gate: `i18n:check` passes for `fil` as if released.

### 16.4 Release

- `RELEASED_LOCALES = ['en', 'fil']`: the switcher appears.
- A Filipino e2e smoke on Chromium, Firefox and WebKit: sign in, Home, the day list, a patient, a form error, a date picker.
- Release note for clinics.

### 16.5 The language follows the person (needs D-25)

- When `GET /me` has `language`: it wins over the device; the switcher saves it with `PATCH /me`; the device value stays only for the sign-in page.
- Emails and the prescription PDF follow it on the backend's side.
- Until D-25: the device keeps the choice and emails stay English.

## 4. Content

### 4.1 Glossary (starts in 16.2, agreed with the translator)

- Which terms stay English (Q78). Likely candidates: brand names, "DocTayo", drug names, ICD codes, "PhilHealth".
- One Filipino word per clinic term (appointment, consultation, walk-in, prescription, branch, practitioner, check in, no-show, sign, void).
- The voice of plans/17 §5.1 (warm, short, say what to do next), and the form of address (Q82).

### 4.2 What CI blocks

A released language with a missing, unreviewed or stale message, or a broken placeholder or plural. A locale literal outside `src/i18n`. A startup bundle over 170 kB.

## 5. Tests and QA

- Unit and component tests stay in English. The Filipino cases use a small test catalogue, so no spec waits for the translator.
- Pseudo-locale checks stay (they test length before Filipino exists).
- E2E stays English, plus the Filipino smoke of 16.4.
- Manual: a screen reader pass in Filipino on Home, Appointments, Patient record and Login (pronunciation follows `lang`); 200% zoom on the longest Filipino strings.

## 6. Code layout (planned)

```
src/i18n/index.ts            Locale ('en' | 'fil' | 'pseudo'), activateLocale, the Intl locale, RELEASED_LOCALES
src/i18n/locales/fil.po      the Filipino catalogue (translator)
src/i18n/review/fil.json     the review record (reviewer)
src/i18n/glossary-fil.md     the glossary
src/i18n/LanguageSwitcher.tsx   or under features/shell and features/auth if each differs (decided in 16.1)
scripts/i18n-check.ts        the CI check, with its spec
```

## 7. Backend dependencies

- **D-25** (open): `language` (`en` / `fil`) on `GET /me` and `PATCH /me`, and Filipino emails. Needed for 16.5 only; 16.0 to 16.4 do not wait for it.
- **Not yet listed:** the prescription PDF in the patient's or the doctor's language (Q84). Added to D-25 if the answer is yes.

## 8. Questions (decided 2026-12-22: the product owner accepted the recommendation of each; Q4a stays open)

| # | Question | Answer |
| --- | --- | --- |
| Q4a | Who translates (a native speaker) and who reviews (a pilot-clinic staff member)? (master plan, still open) | Needed before 16.3. 16.0 to 16.2 can be built first. |
| Q77 | Build 16.0 to 16.2 now, before the translator is named? | **Yes.** It is code and a workflow; nothing Filipino is shown until 16.4. |
| Q78 | Which terms stay English? | The translator proposes, the reviewer decides; brand names, drug names and codes stay English. |
| Q79 | How is a review recorded: the review file of §3 16.2, or a flag in the PO file? | **The review file**: it notices a changed English message and works with any PO editor. |
| Q80 | Filipino dates and times: what `Intl` gives for `fil-PH` (month names such as "Dis") or English month names in Filipino text? | Follow `fil-PH` unless the reviewer finds it unfamiliar to clinic staff; keep the 12-hour clock. |
| Q81 | When the device says Filipino, wait for its catalogue before the first screen, or show English and switch? | **Wait** (the boot screen is already there); switching text under a reader is worse. |
| Q82 | Form of address: "ikaw" / "mo", or "kayo" / "ninyo" (with "po")? | Ask the reviewer; likely the polite "kayo" for patient-facing text, and one choice applied everywhere. |
| Q83 | The public prescription page `/rx/$token`: offer the switcher (stored on that device), or follow the browser language? | **The switcher**, as on sign-in; the browser language is often English on Filipino phones. |
| Q84 | Should the prescription PDF and emails follow the patient's language (a patient field) or the staff member's? | Ask the backend and a clinic; not needed for 16.0 to 16.4. |

## 9. Not in this plan

- Other Philippine languages (Cebuano, Ilocano and others): the same workflow would serve them later.
- Translating anything people type.
- Right-to-left support (not needed for these languages).
