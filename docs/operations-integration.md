# Clinic operations: frontend integration guide (backend Phase 6)

For the people (or AI agent) building the DocTayo web app's operations screens. Read [frontend-integration.md](frontend-integration.md) first (sign-in, tokens, clinic selection, errors, conventions). **The exact request and response shapes are in [openapi.json](openapi.json)** (tags `audit`, `reports`, `tenant`, `patients` and `appointments`; the export is `POST /tenant/export`): regenerate the client types from it. Paths leave out the `/api/v1` prefix.

| Part | Screens | Status |
|---|---|---|
| [A. The audit log](#a-the-audit-log) | "Audit log" for owners and clinic admins | **Available** since 2026-12-18 (6.1) |
| [B. A patient's access history](#b-a-patients-access-history) | "Who opened this record" on the patient page | **Available** (6.1) |
| [C. Reports](#c-reports) | Counts and charts for owners and clinic admins | **Available** (6.2) |
| [D. Appointment reminders](#d-appointment-reminders) | A clinic setting, a patient opt-out, a "reminder sent" mark | **Available** (6.3) |
| [E. Clinic data export](#e-clinic-data-export) | "Download our data" for the owner | **Available** (6.4) |
| [F. Suggested phases](#f-suggested-phases) | How the work could be split; the frontend decides | |

## What changed in the contract

Re-sync the client types (`npm run api:sync` in the web app) before starting. Everything below is additive: no field was removed or renamed.

| Where | Change |
|---|---|
| New routes | `GET /audit-logs`, `GET /audit-logs/actions`, `GET /patients/:patientId/access-log`, `GET /reports/appointments`, `/reports/consultations`, `/reports/patients`, `POST /tenant/export` |
| New permissions in `GET /me` → `permissions` | `audit.read`, `reports.read` (owner, clinic admin), `tenant.export` (owner only) |
| `GET`/`PATCH /tenant` | `appointmentRemindersEnabled` (boolean) |
| `GET`/`PATCH /patients/:patientId` and every patient answer | `appointmentRemindersOptOut` (boolean) |
| Every appointment answer | `reminderSentAt` (date-time or `null`) |
| `GET /reports/appointments` | `remindersSent` in rows and totals |
| CORS | `Content-Disposition` is now readable by the browser (the export's file name) |

## Who may do what

Decide from `GET /me` → `permissions`, never from role names. A doctor who also holds the owner role has both roles' permissions.

| Screen | Permission | Default holders |
|---|---|---|
| Audit log, a patient's access history | `audit.read` | owner, clinic admin |
| Reports | `reports.read` | owner, clinic admin |
| Reminder switch in clinic settings | `tenant.settings.manage` | owner, clinic admin |
| Reminder opt-out on the patient form | `patients.manage` | every role |
| "Reminder sent" on an appointment | `appointments.read` | every role |
| Data export | `tenant.export` | **owner only** |
| The export's "Include medical records" box | `tenant.export` **and** `encounters.read` | an owner who is also a doctor or nurse |

Without the permission the API answers `403`: hide the menu item or section rather than showing an error.

## A. The audit log

`GET /audit-logs` answers `{ data: [...], meta: { nextCursor } }`, newest first.

| Query | Rule |
|---|---|
| `from`, `to` | `YYYY-MM-DD`, whole days in the **clinic's** time zone, both included. Default: the last 7 days. At most 92 days. |
| `action` | One or more action keys; repeat the parameter (`?action=a&action=b`). Unknown keys are `400`. |
| `entityType`, `entityId`, `actorMembershipId` | Exact match. |
| `limit` | 1 to 100, default 50. |
| `cursor` | The previous page's `meta.nextCursor`. `null` means no more pages. Keep the other filters the same between pages. |

Each entry: `id`, `occurredAt` (UTC instant; show it in the clinic's zone), `action`, `actionLabel` (show this), `entityType`, `entityId`, `changedFields` (names only, never values), `actor` (`{ membershipId, fullName }`, or `null` for system events and share-link opens: show "System or public link"), `requestId`, `ip`.

- `GET /audit-logs/actions` → `[{ action, label, category }]` for the action filter. Categories: `account`, `clinic`, `staff`, `patients`, `clinical_summary`, `appointments`, `services`, `consultations`, `prescriptions`, `audit`. It can be cached for the session.
- The staff filter can use `GET /members` (`members.read`, which the same roles hold) for names and membership ids.
- **Every search is logged**, so do not poll or prefetch: fetch when the screen opens, a filter is applied or "Load more" is pressed. No refetch on focus, no retry on `4xx`.
- A link from a row to the record: only for what the user may open (`entityType: patient` → the patient page). Owners have no clinical access, so do not link `encounter` rows to a consultation.
- Do not store the answer (`Cache-Control: no-store`; query cache `gcTime: 0`).

## B. A patient's access history

`GET /patients/:patientId/access-log?cursor=&limit=` answers the same entry shape: everything recorded about the patient (the patient, consultations and prescriptions, clinical summary entries, appointments, share-link opens), with no date limit. `404` for a patient of another clinic. Also logged, so **load it on request** ("Show access history"), not with the patient page.

Say what the rows mean in plain words, using `actionLabel`, `actor.fullName` and the date: "Dr. Reyes opened a consultation, Dec 18, 10:42 AM".

## C. Reports

`reports.read` (owner and clinic admin only; others get `403`). Three reads, counts only: no patient names, and they are **not** logged, so they can be refetched freely.

| Route | `groupBy` (default `day`) | `branchId` | Each row and `totals` |
|---|---|---|---|
| `GET /reports/appointments` | `day`, `month`, `practitioner`, `service`, `branch` | optional | `total`, `byStatus` (`scheduled`, `checked_in`, `completed`, `cancelled`, `no_show`), `walkIns`, `noShowRate`, `remindersSent` |
| `GET /reports/consultations` | `day`, `month`, `practitioner`, `branch` | optional | `started`, `signed`, `voided`, `amended` (amendments written), `prescriptionsIssued` |
| `GET /reports/patients` | `day`, `month` | none | rows: `registered`; totals: `registered`, `activeTotal` |

- **`from` and `to` are required** (`YYYY-MM-DD`, both included, at most 366 days). Days are the branch's own (the clinic's for patients): send calendar dates, never instants.
- The answer is `{ data: { rows: [...], totals: {...} } }`. A row has `key` and `label`: for days and months both are the date (`2026-12-07`, `2026-12`); otherwise `key` is an id and `label` the doctor's, service's or branch's name. Appointments without a service are `key: null`, "No service".
- **Only groups with data are returned.** Fill the missing days or months with zeros before charting. Rows are sorted by date, or by name.
- `noShowRate` is 0 to 1 (show as a percentage), no-shows out of those who were due (completed, checked in and no-shows); it is `null` when none were due: show "—", not 0%.
- `activeTotal` is the patients not archived at the end of the range; a restored patient counts as never archived.
- Each consultation count is dated by its own event (started, signed, voided, amended, issued), so totals of different counts need not match.
- **CSV:** build it in the browser from the rows.

## D. Appointment reminders

The API emails patients by itself: there is nothing to trigger. The web app needs three things.

| Screen | Field | Who |
|---|---|---|
| Clinic settings: a switch "Email patients a reminder the day before" | `appointmentRemindersEnabled` on `GET`/`PATCH /tenant`, **off by default** | change: `tenant.settings.manage` |
| Patient edit form: a checkbox "Do not send appointment reminders" | `appointmentRemindersOptOut` on `GET`/`PATCH /patients/:patientId` (not on registration; `PATCH` needs `version`) | change: `patients.manage` |
| Appointment details: "Reminder sent {date and time}" | `reminderSentAt` on every appointment answer, `null` when none for the current time | whoever sees the appointment |

Show the clinic these rules near the switch:

- Only booked appointments (not walk-ins) still `scheduled`, for a patient with an email who has not opted out.
- Sent within the 24 hours before the start, never in the last 2 hours, and not between 9 PM and 7 AM.
- An appointment booked less than 12 hours ahead gets none.
- A moved appointment gets a new reminder. A cancelled one gets nothing, and no cancellation notice is sent.

`reminderSentAt` means the reminder was queued, not that it arrived: word it "Reminder sent", never "delivered" or "read". Replies go to the clinic's `contactEmail` and the email asks the patient to call the branch's phone, else the clinic's, so remind the clinic to fill both in. `GET /reports/appointments` rows and totals also carry `remindersSent`.

## E. Clinic data export

`POST /tenant/export` with `{ currentPassword, includeMedicalRecords }` (both required) answers a ZIP file. Show it to holders of `tenant.export` only (**owner**).

- **Dialog:** a password field, a warning that the file holds patients' personal data, and a checkbox "Include medical records" **shown only when `permissions` has `encounters.read`** (otherwise send `false`).
- **Download:** the call needs the `Authorization` header, so it cannot be a plain link. Read the response as a blob and save it under the name in `Content-Disposition` (`doctayo-export-{clinic}-{date}.zip`). Show a spinner; a large clinic takes a few seconds or more.
- A connection that breaks mid-download is a failed export: discard the partial file.
- **Three attempts per user per day,** wrong passwords included: `429` with `Retry-After` (seconds). Say when to try again.
- Every owner gets an email about each export. Say so in the dialog.
- Errors: `400` `PASSWORD_INCORRECT` on `currentPassword`; `403` (no permission, or medical records without `encounters.read`). Error answers are JSON, also when the request asked for a file.

## F. Suggested phases

A suggestion only: the frontend decides the order and the split. Each step stands on its own.

1. **Small additions to existing screens** (part D): the reminder switch on clinic settings, the opt-out checkbox on the patient edit form, "Reminder sent" on appointment details. Mostly form fields after the type re-sync.
2. **Reports** (part C): one screen with a date range, a `groupBy` picker and a branch filter, a table and a chart, CSV from the rows. Read-only and not logged, so it is safe to iterate on.
3. **Audit log** (parts A and B): the filtered list with "Load more", then the access history on the patient page. Mind the rule that every load is logged (no polling, prefetching or refetch on focus).
4. **Data export** (part E): the owner-only dialog and the blob download. Small, but test the error paths (wrong password, `429`, the medical-records box).

Doing 1 first lets the clinic switch reminders on while the rest is built.

## Errors

| Code | HTTP | When |
|---|---|---|
| `VALIDATION_FAILED` | 400 | A bad or (for reports) missing date, `from` after `to`, over 92 days for the log or 366 for a report (`to`), an unknown action or `groupBy`, a bad id or cursor, `limit` outside 1 to 100: show `details[].message` at the field |
| `VALIDATION_FAILED` + `PASSWORD_INCORRECT` | 400 | Export: wrong `currentPassword`; show it at the password field |
| `FORBIDDEN` | 403 | The screen's permission is missing; the export with `includeMedicalRecords: true` without `encounters.read` |
| `RATE_LIMITED` | 429 | A fourth export attempt in a day; `Retry-After` is in seconds |
| `NOT_FOUND` | 404 | Unknown patient; a report's `branchId` that is not this clinic's |
| `INTERNAL_ERROR` | 500 | Also when the look cannot be logged: nothing is returned; offer "Try again" |

## Seeded data

After `npm run db:migrate:deploy` and `npm run db:seed:dev` (password `dev-password-change-me-123`), sign in as `owner@sunrise.test`: the seed's own actions are already in the log, and `GET /patients/:patientId/access-log` of a seeded patient shows what the seed did to them. Sunrise has reminders on and tomorrow's sample appointment qualifies; with `MAIL_TRANSPORT=log` or `file` you see it once the job runs (every 10 minutes, outside 9 PM to 7 AM).
