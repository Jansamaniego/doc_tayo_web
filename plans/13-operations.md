# Phase 13: Clinic operations (reminders, reports, audit log, data export)

Status: **approved** (2026-12-21) with the recommended answers to Q69 to Q76 (§8). **built** (13.0 to 13.5 and M33, 2026-12-21, see "As Built").

Backend: **available** since 2026-12-18, backend Phase 6 (6.1 to 6.4). The guide is [docs/operations-integration.md](../docs/operations-integration.md). Shapes are in `docs/openapi.json` (tags `audit`, `reports`, `tenant`, `patients`, `appointments`). The contract is already synced (`npm run api:check` passes). Billing is **not planned** on the backend (postponed 2026-12-18), so master-plan Phase 12 waits.

## 1. What the backend gives

| Part | Calls | Who (`GET /me` permissions) |
| ---- | ----- | --------------------------- |
| D. Reminders | `appointmentRemindersEnabled` on `GET`/`PATCH /tenant`; `appointmentRemindersOptOut` on `GET`/`PATCH /patients/:patientId`; `reminderSentAt` on every appointment | switch: `tenant.settings.manage`; opt-out: `patients.manage`; the mark: whoever sees the appointment |
| C. Reports | `GET /reports/appointments`, `/reports/consultations`, `/reports/patients` (`from`, `to` required, at most 366 days; `groupBy`; `branchId`) | `reports.read` (owner, clinic admin) |
| A. Audit log | `GET /audit-logs` (filters, cursor, at most 92 days), `GET /audit-logs/actions` | `audit.read` (owner, clinic admin) |
| B. Access history | `GET /patients/:patientId/access-log` (cursor) | `audit.read` |
| E. Data export | `POST /tenant/export` `{ currentPassword, includeMedicalRecords }`, answers a ZIP | `tenant.export` (owner only); medical records also need `encounters.read` |

- Reports are counts only and are **not logged**: they may be read again freely.
- Every audit log search and every access history read **is logged**: never prefetched, polled or refetched on focus.
- The API emails reminders by itself. The app only shows the switch, the opt-out and the mark.
- No new error codes. `PASSWORD_INCORRECT` and `RATE_LIMITED` already have messages.

## 2. What the app has today

- **The re-sync broke the build** (a spec fixture lacked the new required `appointmentRemindersOptOut`). Fixed in 13.0.
- **Startup JavaScript was 169.3 kB of the 170 kB budget.** The English message catalogue loads at startup and holds every message of every page, and this phase adds about 150 messages. 13.0 brought it to 163.6 kB (§10).
- Already there: the Clinic page (`ClinicProfilePage`, details form), the patient edit form (every field is text), the appointment page (`DetailRow`s), `Switch`, `Checkbox`, `CheckboxGroup`, `DateRangePicker`, `DataTable`, `Combobox`, `saveBlob`, `ActionWithReason` and `useRateLimitReason` (429 countdown), `applyApiErrors`, the navigation in `AuthenticatedShell` (items carry a `requires` permission).
- No chart library.

## 3. Decisions (fixed by the guide or by our rules)

| # | Decision | Why |
| - | -------- | --- |
| OP-1 | **13.0 makes room in the startup budget** first, by the answer to Q69. | Every new message grows the startup catalogue. |
| OP-2 | **Menus and buttons follow `GET /me` permissions**, never role names. A page under a permission sits in `<RequirePermission>`, so a typed address shows "no access" and asks for nothing. | AGENTS.md. |
| OP-3 | **Logged reads are made only when asked.** The audit log reads when the page opens, when **Apply** is pressed and when **Load more** is pressed. The access history reads only after **Show access history**. `gcTime: 0`, no refetch on focus or reconnect, no retry on `4xx`. | Each read is a log entry (guide part A). |
| OP-4 | **Dates are calendar days in the clinic's zone** (`YYYY-MM-DD`), sent as they are. Moments (`occurredAt`, `reminderSentAt`) are shown in the clinic's zone through `src/lib/datetime`. | The API counts whole clinic days. |
| OP-5 | **Report filters live in the address** (`from`, `to`, `groupBy`, `branchId`): ids and dates only, no names. Back, reload and a shared link show the same report. Audit log filters stay in page state, so a reload does not repeat a logged search unasked. | Privacy rule: ids only in URLs. |
| OP-6 | **Missing days or months are filled with zeros** before the table and chart. `noShowRate` shows as a percentage, and "—" when it is `null`. | Guide part C. |
| OP-7 | **CSV is built in the browser** from the rows on screen and saved with `saveBlob`. Values that start with `=`, `+`, `-` or `@` are prefixed with `'`, so a spreadsheet does not run them. | Guide part C; names of doctors and services could start with those. |
| OP-8 | **An audit row links only to what the reader may open**: a patient row to the patient page (when they have `patients.read`). Never a consultation or prescription link. `actor: null` reads "System or public link". | Guide part A. Owners have no clinical access. |
| OP-9 | **"Reminder sent", never "delivered" or "read".** | The API only queues the email. |
| OP-10 | **The export is a blob download** with the access token (not a link), saved under the name from `Content-Disposition`. A broken download saves nothing. The password is sent once and never kept. `429` shows when to try again (`Retry-After`). The dialog says that every owner gets an email. | Guide part E, ADR-0024. |
| OP-11 | **"Include medical records" is shown only with `encounters.read`**; otherwise `false` is sent. | Guide part E. |
| OP-12 | **Every new page is a lazy chunk under 100 kB.** | Budget. |

## 4. Sub-phases

The order follows the guide's part F. Each is usable on its own.

| Sub-phase | Milestone | Who | What it delivers |
| --------- | --------- | --- | ---------------- |
| 13.0 Catch-up and budget room (built) | M27 | | The fixture fixed (typecheck green). The startup room of Q69. |
| 13.1 Reminders (built) | M28 | owner, clinic admin; every role for the opt-out and the mark | The clinic switch, the patient opt-out, "Reminder sent" on the appointment page. |
| 13.2 Reports (built) | M29 | owner, clinic admin | `/reports`: appointments, consultations and patients; dates, grouping, branch; a table, a chart, CSV. |
| 13.3 Audit log (built) | M30 | owner, clinic admin | `/audit-log`: filters, the list, **Load more**. |
| 13.4 Access history (built) | M31 | owner, clinic admin | "Access history" on the patient page. |
| 13.5 Data export (built) | M32 | owner | "Download the clinic's data" on the Clinic page. |
| End-to-end (built) | M33 | | The real API, Chromium. |

### 13.0 Catch-up and budget room

- `patient-form-values.spec.ts`: its patient gets `appointmentRemindersOptOut: false`. Other fixtures get it where a full patient is compared.
- Q69 (recommended): the five startup checks (`config/env.ts`, `api/errors.ts`, `api/session/refresh.ts`, `lib/preferences.ts`, the gallery route) are written as plain type checks, so zod leaves the startup JavaScript (about 6.6 kB). zod stays for later use through `@/lib/zod.ts`.
- **Tests (M27):** the existing specs of those five files (they protect the behaviour); `npm run size` passes with at least 5 kB to spare.

### 13.1 Reminders

- **Clinic page:** a new section "Appointment reminders" for `tenant.settings.manage`, with a `Switch` "Email patients a reminder the day before" (Q75: it saves when switched). Below it, the rules in plain words (guide part D). A note when the clinic's contact email is not set: replies go there. Read-only text for those without the permission ("On" or "Off", with the reason).
- **Patient edit form:** a `Checkbox` "Do not send appointment reminders" (`patients.manage`). Not on registration (the API has no such field there). The form's values are text today; the checkbox is the one true/false field and is sent only when changed, with `version`.
- **Patient page:** "Appointment reminders: not sent to this patient" when opted out.
- **Appointment page:** a row "Reminder" with "Sent {date} at {time}" (branch time) or "Not sent", only for booked appointments.
- **Tests (M28):** the switch saves `{ appointmentRemindersEnabled }` to the opened clinic and confirms with a toast; a failure stays on the page and turns the switch back; read-only without the permission; the opt-out sends only that field with `version`, and `VERSION_CONFLICT` shows the existing notice; the mark in the branch's zone (New York and Manila runs); no mark on a walk-in; axe.

### 13.2 Reports

- Route `/reports`, under `<RequirePermission permission="reports.read">`, a menu item "Reports" (Q70).
- Three tabs (Q71): **Appointments**, **Consultations**, **Patients**, each its own address (`/reports/appointments`, …) so a tab is a link.
- Filters (OP-5): a period (Q72: "This month" by default; quick choices Last 7 days, Last 30 days, This month, Last month, This year; or a custom range with `DateRangePicker`, at most 366 days), "Group by" (day, month, practitioner, service, branch, as each report allows) and a branch (`branches.read` list; not on the patients report).
- Totals first as large numbers, then the chart (Q73), then the table (`DataTable`, the readable version of the chart), then **Download CSV** (OP-7).
- Appointments: total, completed, cancelled, no-shows, walk-ins, no-show rate, reminders sent. Consultations: started, signed, voided, amended, prescriptions issued (a note that each is counted on its own date). Patients: registered, and active at the end of the period.
- **Tests (M29):** required dates sent as calendar days; days with no data appear as zeros; `noShowRate` `null` shows "—"; branch and `groupBy` in the address and in the request; "No service" row; a `400` shows the API's field message; `403` cannot happen (the page is guarded) but a lost permission shows "no access"; CSV content and the formula guard; reloading keeps the report; axe at 1280 and 360 px.

### 13.3 Audit log

- Route `/audit-log`, under `<RequirePermission permission="audit.read">`, a menu item "Audit log" (Q70).
- Filters (OP-3, OP-5): dates (default the last 7 clinic days; at most 92), actions (`GET /audit-logs/actions`, grouped by category, a `CheckboxGroup` in a dialog or a `Combobox`, Q74), staff member (`GET /members`). **Apply** reads; nothing reads while choosing.
- Each entry: the date and time in the clinic's zone, `actionLabel`, who ("System or public link" for `null`), the changed field names, the record (a patient link per OP-8), and under "Details" the request id and IP address.
- **Load more** appends the next page with the same filters. The count shown is "Showing {n} entries".
- **Tests (M30):** one read on open, one per **Apply**, one per **Load more**, none on focus or reconnect; repeated `action` parameters; the cursor sent with unchanged filters; a range over 92 days (both ends counted) refused before sending; `null` actor; patient rows link, encounter rows do not; a `500` offers **Try again** (it can mean the look could not be logged); axe at 1280 and 360 px.

### 13.4 Access history

- Patient page, for `audit.read`: a section "Access history" with **Show access history**. Nothing is read before the press.
- Sentences per entry: "{who} {actionLabel}, {date}, {time}". **Load more** as in 13.3. `404` reads "This patient was not found."
- **Tests (M31):** no read with the page; one read on the press; the section hidden without `audit.read`; the clinic id in the key; axe.

### 13.5 Data export

- Clinic page, for `tenant.export` only: a section "The clinic's data" with **Download the clinic's data…**, which opens a dialog:
  - the warning that the file holds patients' personal data, and that every owner gets an email about it;
  - **Current password**;
  - "Include medical records" (OP-11);
  - **Download**, with "Preparing the file…" while it runs.
- The file name comes from `Content-Disposition`; when the header is missing, `doctayo-export-{date}.zip`.
- **Tests (M32):** the request body; `PASSWORD_INCORRECT` at the password field, which keeps nothing typed after closing; the medical-records box only with `encounters.read`; `429` with a countdown from `Retry-After`; a `403`; the blob saved with the header's name; the password never in a toast, the address or storage; axe.

### M33: End-to-end (real API)

Chromium, against a freshly seeded API. Sunrise is read; writes happen in a clinic the spec creates, or on a patient the spec registers.

1. `operations.spec.ts`, Sunrise as `owner@sunrise.test`: the reports show the seed's appointments; the audit log shows entries and **Load more**; a seeded patient's access history. Reception and the doctor see no Reports or Audit log menu, and a typed `/audit-log` shows "no access".
2. `clinic-settings.spec.ts`, the created clinic as its owner: reminders switched on and kept after a reload; a wrong password shows the field error; the export without medical records starts with `PK`, has the server's name and appears in the audit log. (A new owner holds no clinical role, so there is no medical records box.)
3. `patient-registration.spec.ts`: the reminder opt-out, set and cleared, kept after a reload.

**Not testable here:** a reminder email arriving (the API's job runs every 10 minutes, outside 9 PM to 7 AM).

## 5. Code layout (planned)

```
src/features/clinic/profile/RemindersSection.tsx       (13.1, built)
src/features/clinic/export/ExportSection.tsx, ExportDialog.tsx   (13.5, built)
src/features/clinic/api/export.ts                          (13.5, built)
src/features/reports/                                     (13.2, built) api/reports.ts, ReportsPage.tsx, ReportFilters.tsx, BarChart.tsx, csv.ts, period.ts, report-search.ts
src/features/audit/                                       (13.3, 13.4 built) api/audit.ts, AuditLogPage.tsx, AuditEntry.tsx, ActionFilter.tsx, AccessHistory.tsx
src/routes/_app/_clinic/reports.tsx, reports/{index,$report}.tsx, audit-log.tsx (built)
tests/e2e/operations.spec.ts                              (M33; built; the export and the reminder writes are in clinic-settings.spec.ts and patient-registration.spec.ts)
```

## 6. Acceptance

- Typecheck, every spec and `npm run size` pass after 13.0, and stay green.
- No logged read the person did not ask for.
- Report numbers match the API's totals; missing days are zeros.
- Each screen hidden from roles without its permission, and "no access" for a typed address.
- Everything passes axe at 1280 and 360 px.

## 7. Backend dependencies

None needed.

## 8. Questions (decided 2026-12-21: the product owner accepted the recommendation of each)

| # | Question | Recommended | Other choices |
| - | -------- | ----------- | ------------- |
| Q69 (decided 2026-12-21) | How do we make room in the startup budget (OP-1)? | **Write the five startup checks without zod** (about 6.6 kB, small). | Split the English messages per page (bigger change, more room); raise the budget on purpose. |
| Q70 | Where do Reports and the Audit log go? | **Two menu items**, "Reports" and "Audit log", each shown by its permission. | Tabs on the Clinic page (fewer menu items, but the Clinic page is open to every role). |
| Q71 | One reports page or three? | **One page with three tabs**, each tab its own address. | Three menu items; one long page. |
| Q72 | The default report period? | **This month so far**, grouped by day, with quick choices and a custom range. | Last 30 days. |
| Q73 | How is the chart drawn? | **Our own simple SVG bar chart** (no library, no runtime styles, tokens only), with the table as the accessible version. | A chart library (bigger, and many inject styles, which the CSP forbids); table only. |
| Q74 | How are actions chosen in the audit log filter? | **A dialog with checkboxes grouped by category**, and "All actions" by default. | A searchable multi-select. |
| Q75 | Does the reminder switch save at once? | **Yes**, with a toast, and the error on the page. | Part of the clinic details form, saved with **Save**. |
| Q76 | Where is the data export? | **A section on the Clinic page**, shown to owners only. | A page of its own. |

## 9. Not in this plan

- Billing and revenue reports (the backend postponed billing).
- Sending reminders by SMS, choosing the reminder time, or a cancellation notice (the API has none).
- Scheduled or stored exports (the API streams one file per request, backend `later.md` L-50).
- Charts beyond bars (lines, pies).

## 10. As Built

### 13.0 Catch-up and budget room (2026-12-21)

Built as planned (OP-1, Q69, the tests of M27), with these differences:

- **zod is now in no built file.** The five startup checks were its only users, so it left the startup JavaScript and every lazy chunk. `src/lib/zod.ts` and its spec stay for later use.
- **A shared helper:** `src/lib/guards.ts` (`isRecord`, `isOptionalText`, + spec), used by three of the checks (the third-copy rule).
- **The checks keep zod's rules:** a left-out optional value is fine, `null` is not; an empty token is refused; unknown configuration keys are ignored.
- **One small difference:** the component gallery (development and e2e builds only) reads an address value that is neither text, a number nor true/false as "not given". zod turned it into `"[object Object]"`. Its spec now calls `validateSearch` as a function, like every other route's.
- **Specs added first, passing on the zod code** so they pin its behaviour: a DSN that is not an address, values that are not text, unknown keys (configuration); a malformed `details` item, `details` not a list, a request id or message that is not text, an error without details (API errors); a `200` without a usable token (refresh); a stored "no branch" and a branch that is not text (preferences).
- **Files:** `src/config/env.ts`, `src/api/errors.ts`, `src/api/session/refresh.ts`, `src/lib/preferences.ts`, `src/routes/components-gallery.tsx`, their specs, `src/lib/guards.ts` (+ spec), `patient-form-values.spec.ts`, `AGENTS.md`.

Verified (2026-12-21): typecheck failed first (3 errors, the fixture), then passed; 193 Vitest files, 2929 specs (New York), and the Manila pass, now with `src/config` and `src/routes` (107 files, 1485 specs); lint, format check, `i18n:extract`, `api:check`, `tokens:check`, `build` and `storybook:build` pass. **`size` passes: startup JavaScript 163.6 kB of 170 kB gzip** (169.3 before), 6.4 kB to spare. Chromium e2e against the real API on a throwaway database: `smoke`, `clinic-settings`, `patients` and `prescriptions` (30 tests) pass.

Not verified: Firefox, WebKit and the other e2e specs.

### 13.1 Reminders (2026-12-21)

Built as planned (the tests of M28), with these differences:

- **Where the section lives:** `features/clinic/profile/RemindersSection.tsx`, beside the Clinic page. A `reminders/` folder would have held one file.
- **The time on the appointment page is the branch's**, like every other time there. When the branch's zone differs from the clinic's, the page already says which zone it uses.
- **The opt-out is held beside the edit form's values**, not inside them: the values are all text and registration has no such field. It is part of the "changes are lost" question, and of the notice after `VERSION_CONFLICT` ("Appointment reminders: Send → Do not send"). If only the other person changed it, the box takes their value.
- **The switch** shows the chosen value while saving, and cannot be pressed again until the answer arrives. A failure shows the message with the request id and the switch goes back.
- **Reminder row:** every appointment that is not a walk-in, including cancelled ones ("Not sent").
- **Files:** `RemindersSection.tsx`, `ClinicProfilePage.tsx`, `EditPatientPage.tsx`, `VersionConflictNotice.tsx`, `PatientPage.tsx`, `AppointmentPage.tsx`, their specs, `src/test/appointments.ts`, the two catalogues, `tests/e2e/clinic-settings.spec.ts` and `patient-registration.spec.ts` (one case each).

Verified (2026-12-21): the 12 new behaviour specs failed first, then passed (the "no box on registration" spec passes by design); 193 Vitest files, 2944 specs (New York), and the Manila pass (130 files, 1905 specs, now with patients and appointments); typecheck, lint, format check, `i18n:extract` and `build` pass; startup JavaScript 164.0 kB of 170 kB. Chromium e2e against the real API on a throwaway database: `clinic-settings`, `patient-registration`, `patients` and `smoke` (34 tests) pass.

Not verified: Firefox, WebKit and the other e2e specs. A reminder email arriving. The "Sent" row against the real API (no e2e for the appointment page; unit specs only).

### 13.2 Reports (2026-12-21)

Built as planned (OP-5 to OP-7, Q70 to Q73, the tests of M29), with these differences and choices:

- **Addresses:** `/reports/appointments`, `/reports/consultations`, `/reports/patients`; `/reports` and an unknown name go to Appointments. Filters are `from`, `to`, `groupBy`, `branchId`; anything else is dropped. Switching reports keeps the period and branch, not the grouping.
- **The chart** shows one number per report: appointments in total, consultations started, patients registered. Days and months are columns; practitioners, services and branches are labelled rows. It is hidden from screen readers because the table below holds every number.
- **The table is a table on phones too** (it scrolls sideways inside its box). Cards of eight numbers for every day of a month would be far too long.
- **A change to the shared `DataTable`:** a heading with a hyphen ("No-shows", "Walk-ins") no longer breaks at the hyphen. Headings still wrap between words.
- **Custom range:** nothing is asked while a date is missing or the end is before the start. The 366-day limit is left to the API, whose message is shown with the two date fields.
- **CSV:** days and months are written as `2026-12-02` and `2026-12`, rates as percentages, "no rate" as an empty cell. The file starts with a UTF-8 mark so spreadsheets read accents, and is named `{report}-{from}-to-{to}.csv`.
- **A lost permission** needs nothing new: a `403` already makes the app read the permissions again, and the page guard then shows "no access". No spec was added for it here.
- **Files:** `features/reports/*` (+ specs), the three route files, `AuthenticatedShell.tsx` (the menu item), `lib/datetime/plain-date.ts` (`formatPlainMonth`), `tokens/pairings.ts` (chart bars), `data-table.tsx`, `app/routes.spec.tsx`, the catalogues, `routeTree.gen.ts`, `tests/e2e/operations.spec.ts`.

Verified (2026-12-21): the new specs failed first, then passed; 197 Vitest files, 2983 specs (New York); the Manila pass of `lib` and `features/reports`; typecheck, lint, format check, `i18n:extract`, `tokens:check`, `build` and `storybook:build` pass; startup JavaScript 164.9 kB of 170 kB; the report page is its own 4.7 kB chunk. Chromium e2e against the real API on a throwaway database: `operations` (3 tests, 1280 and 360 px) and `smoke` pass.

Not verified: Firefox, WebKit and the other e2e specs. A period with several practitioners, services or branches against the real API (the seed has one practitioner; unit specs only). Opening the CSV in a spreadsheet program.

### 13.3 Audit log (2026-12-21)

Built as planned (OP-3, OP-5, OP-8, Q70, Q74, the tests of M30), with these choices:

- **The range** is at most 92 days with both ends counted, as the backend counts it.
- **Reading:** once on opening, once per **Apply** (also with unchanged filters) and once per **Load more**, which uses the filters the list was read with, not ones chosen since. No automatic retry of any kind. A `500` or a network failure offers **Try again**; a `4xx` shows the API's message without it. If only the next page fails, the entries already shown stay.
- **Actions:** a button "Actions: all" or "Actions: {n} chosen" opens a dialog with checkboxes by category, with **Clear** and **Done**.
- **Staff member:** a select of up to 100 members (`members.read`; hidden without it). Removed members are not in it, because `GET /members` leaves them out by default. A clinic with more than 100 staff would not see the rest: a searchable list is the fix when needed.
- **Changed fields** are the API's own names (`practitionerMembershipId`), since the API sends no plain-words version. Backend request if this reads badly to clinic staff.
- **A clinic switch** starts the page afresh.
- **Files:** `features/audit/*` (+ spec), `routes/_app/_clinic/audit-log.tsx`, `AuthenticatedShell.tsx` (the menu item), `app/routes.spec.tsx`, the catalogues, `routeTree.gen.ts`, `tests/e2e/operations.spec.ts`.

Verified (2026-12-21): the new specs failed first, then passed; 198 Vitest files, 2999 specs (New York); the Manila pass of `lib`, `app`, `features/reports` and `features/audit`; typecheck, lint, format check, `i18n:extract` and `build` pass; startup JavaScript 165.4 kB of 170 kB; the audit log is its own 3.2 kB chunk. Chromium e2e against the real API on a throwaway database: `operations` (6 tests, including a second page loaded, 1280 and 360 px) passes.

Not verified: Firefox, WebKit and the other e2e specs. Filtering by staff member against the real API (unit specs only).

### 13.4 Access history (2026-12-21)

Built as planned (OP-2, OP-3, the tests of M31), with these choices:

- **Where:** the last section of the patient page (`features/audit/AccessHistory.tsx`), with one line saying that looking at the list is recorded too.
- **The sentence** is "{who} {actionLabel}, {date}, {time}" in the clinic's zone. The label's first letter is lowered ("Dr. Reyes opened a consultation"). No actor reads "System or public link".
- **Each read is asked for:** once on **Show access history**, once per **Load more**. Another patient, or a clinic switch, starts unpressed.
- **Errors:** `404` reads "This patient was not found."; a `500` or a network failure offers **Try again**; if only the next page fails, the entries already shown stay.
- **Shared with the audit log:** the "read only when asked" query settings and the retry rule, in `api/audit.ts`.
- **Files:** `AccessHistory.tsx` (+ spec), `api/audit.ts`, `AuditLogPage.tsx`, `PatientPage.tsx` (+ 2 specs), the catalogues, `tests/e2e/operations.spec.ts` (one case).

Verified (2026-12-21): the new specs failed first, then passed; 199 Vitest files, 3010 specs (New York); the Manila pass of `lib`, `app`, `features/audit` and `features/patients`; typecheck, lint, format check, `i18n:extract` and `build` pass; startup JavaScript 165.6 kB of 170 kB. Chromium e2e against the real API on a throwaway database: `operations` (7 tests) and `patients` (9) pass.

Not verified: Firefox, WebKit and the other e2e specs.

### 13.5 Data export and the end of M33 (2026-12-21)

Built as planned (OP-10, OP-11, Q76, the tests of M32), with these differences and choices:

- **The dialog stays open while the file is prepared** (Close, Escape and Cancel do nothing then), so a file is never saved after the person has left.
- **The password** is asked for on each opening, sent once, and dropped with the dialog; the request's cache entry has `gcTime: 0` and is never retried.
- **The clinic** the dialog was opened for is sent with the request; a switch in another tab closes the dialog.
- **`formatWait` now says hours** ("Please wait 2 hours…") from one hour up, because the export's limit is per day. The sign-in waits are shorter and read as before.
- **A broken download** is reported as a connection failure and saves nothing.
- **Files:** `features/clinic/export/*` (+ spec), `features/clinic/api/export.ts`, `ClinicProfilePage.tsx`, `features/auth/countdown.ts` (+ spec), the catalogues, `tests/e2e/clinic-settings.spec.ts` and `operations.spec.ts`.

Verified (2026-12-21): the new specs failed first, then passed; 200 Vitest files, 3023 specs (New York); the Manila pass of `lib`, `app`, `features/clinic` and `features/auth`; typecheck, lint, format check, `i18n:extract`, `api:check`, `build` and `storybook:build` pass; startup JavaScript 165.8 kB of 170 kB. Chromium e2e against the real API on a throwaway database: `clinic-settings` (11 tests, with a real export) and `operations` (9) pass.

Not verified: Firefox, WebKit and the other e2e specs after this change. The export with medical records against the real API, and the contents of the ZIP beyond its first two bytes. The `429` answer against the real API (unit spec only).
