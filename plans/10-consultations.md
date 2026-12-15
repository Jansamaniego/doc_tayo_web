# Phase 10: Consultations and medical records

Status: **in progress**: 10.0 and 10.1 built (2026-11-29), 10.2 to 10.5 built (2026-11-30), see "As Built"; the end-to-end milestone M6 is not done. **10.6 (P10-23 to P10-25) and 10.7 (P10-26 to P10-29) were approved and built 2026-12-01.** Written and **approved by the product owner** 2026-11-29, including every decision and the default answers to Q37 to Q40 (§11). Backend: **partly available**. Backend Phase 5, sub-phase **5.4 "Consultations"**, shipped: starting a consultation, intake and vital signs, the four SOAP notes with server-side autosave, diagnoses, sign, amend, void, the record and a patient's history ([docs/consultations-integration.md](../docs/consultations-integration.md), [docs/clinical-integration.md](../docs/clinical-integration.md) §5.4, [docs/error-codes.md](../docs/error-codes.md) "Phase 5.4 codes", `docs/openapi.json`, now **82 operations**, tag `encounters`). **Not available yet:** prescriptions and the ICD-10 code search (backend 5.5, which the backend also assigns to frontend Phase 10); they are added to this plan as 10.8 onward when they ship. Depends on Phase 6 (the patient page, the opened-clinic rule P6-4, `LeaveGuard`), Phase 7 (the directory and practitioner pickers) and Phase 9 (the appointment page, the day view, `useKeptForClinic`, `ChangedMeanwhile`).

**Numbering.** "Phase 10" and "10.x" are the frontend's; "5.4" and "5.5" are the **backend's** sub-phases. The API calls a consultation an **encounter**; the screens say **Consultation** and the code uses `encounter` only where it names the API (paths, types, hooks).

| Sub-phase | Milestone | Who uses it | What it adds |
| --------- | --------- | ----------- | ------------ |
| 10.0 Foundations | M0 | everyone | Regenerated types; the three new error codes; `membershipId` in the session (and "My appointments" uses it); the encounter query hooks that never read a record on their own; one write at a time per consultation |
| 10.1 Start a consultation and the consultation page | M1 | doctor, nurse (`encounters.intake`, `encounters.read`) | **Start consultation** from a checked-in appointment or walk-in (or open the one it has); the consultation page, read-only |
| 10.2 Intake | M2 | doctor, nurse (`encounters.intake`) | Chief complaint with autosave; record and remove sets of vital signs |
| 10.3 The doctor's note | M3 | doctor (`encounters.document`) | The four SOAP notes with autosave, "someone else saved first", diagnoses, handing over to another practitioner |
| 10.4 Sign, amend, void | M4 | doctor (`encounters.sign`) | Sign with confirmation; amendments beside the signed note; void a draft started by mistake |
| 10.5 Reading records | M5 | doctor, nurse (`encounters.read`) | **Consultations** on the patient page (loaded on request); **Unsigned consultations** list (grown into the lists of 10.7); the consultation of a completed appointment |
| 10.6 Past consultations while consulting | M7 | doctor, nurse (`encounters.read`) | On the consultation page: the patient's other consultations, loaded on request, and any one of them readable in place |
| 10.7 Consultation lists by status | M8 | doctor, nurse (`encounters.read`) | `/consultations` becomes **Consultations**: **Unsigned**, **Signed** and **Voided**, for one practitioner or all, in pages |

End-to-end runs for all of them are milestone M6.

## 1. Objectives

- A doctor writes the consultation note without ever losing typed text: it is saved on the server as they type, never in the browser.
- Nothing is overwritten unseen: a change made elsewhere (another tab, the nurse adding vital signs) is shown before the doctor saves or signs over it.
- A signed record never changes on screen or on the server; corrections are amendments shown beside it with their author.
- Medical records reach only clinical roles, and the app never reads a record the person did not open: every read is written to the clinic's audit log.
- Owners, clinic admins and receptionists see no consultation screen, control or link at all.

## 2. Decisions

| #      | Decision | Why |
| ------ | -------- | --- |
| P10-1  | **Routes:** `/consultations` (**Consultations**: the lists, 10.5 and 10.7) and `/consultations/$encounterId` (the consultation page) under `RequirePermission('encounters.read')`; `/consultations/new` (start, 10.1) also under `encounters.intake`. The address carries ids only. One navigation item, **Consultations** (clipboard icon), after Appointments, shown with `encounters.read` (Q37, decided). The tab title is "Consultation", never a patient's name (Q25). | Same guard pattern as Phases 5 to 9; the guide: "do not show them a Consultation tab at all". |
| P10-2  | **Every record read is deliberate.** `GET /encounters/:id` and `GET /patients/:patientId/encounters` are logged by the server, so their hooks have `refetchOnWindowFocus: false`, no interval, `retry: false` (a `500` means the log could not be written: the person presses **Try again**), `gcTime: 0`, and are never prefetched. After a write the answer replaces the cached record (`setQueryData`); the record is **not** read again. The not-logged lists (`GET /encounters?…`) follow the ordinary rules. | The guide, "Opening a record is recorded": "do not prefetch records the user did not open, and do not poll them". |
| P10-3  | **One write at a time per consultation.** Every write (save, vital signs, diagnoses, sign, void) goes through one queue per consultation (`src/features/consultations/write-queue.ts`): in the order made, each sent with the `version` of the answer before it, each answer replacing the record. A failure stops the queue; what was waiting is kept on the form, not sent. | The guide: "Two writes in flight can make the second one stale. Queue them in the order the user made them." |
| P10-4  | **`membershipId` comes from `GET /me`** (backend request D-35, delivered with 5.4) and joins the session beside `practitionerProfileId`, read again after a clinic switch (as P7-5). **My appointments** (P9-7) uses it and stops reading the practitioner profile for it; the profile is still read for "my branches first". | One request less; the consultation lists need the same id. |
| P10-5  | **Starting a consultation is a page, not a side effect of opening one** (`/consultations/new?appointment=<id>`). It reads the appointment and `GET /encounters?appointmentId=`: if the appointment already has a consultation (not voided), the page goes straight to it; otherwise it shows the patient, branch and time and a **Practitioner** picker starting on the appointment's (a covering doctor may be chosen, P9-12's picker), and **Start consultation** sends `POST /encounters` with an `Idempotency-Key` (one per open page) and the opened clinic. **Start consultation** shows on a `checked_in` appointment (booked or walk-in) on the appointment page and as a row button on the day view, for people with `encounters.intake`. A consultation without an appointment is not offered in this phase (Q38). | The guide, part A; a page keeps a double press or a slow answer from starting two. |
| P10-6  | **Start refusals:** `409 CONFLICT` → the appointment is read again; if it has a consultation now, the page opens it, otherwise "This appointment is no longer checked in." with a link to it. `409 PATIENT_ARCHIVED` → "This patient record is archived." with a link to the patient page. `422 NOT_A_PRACTITIONER` → under Practitioner, the picker read again. `400` on `branchId` → "This branch is closed." | The guide's table, part A. |
| P10-7  | **The consultation page** shows, for everyone with `encounters.read`: a header (patient name and number, sex and age from `birthDate` on the branch's today, the branch, the practitioner who will sign, the status as icon and word: **In progress**, **Signed**, **Voided**, and when it started, in the branch's zone), the patient's **allergies** (read with `GET /patients/:patientId`, which is not a medical record and is not logged), the chief complaint, the vital signs (oldest first, with BMI), the four notes, the diagnoses (primary first) and, once signed, who signed and when, then the amendments with author and time. What each person may change is editable for them while it is a draft; everything else is text. A voided consultation says why. | The guide, "The consultation"; allergies are checked before anything else (as on the patient page, Phase 6). |
| P10-8  | **Autosave:** a note saves **3 seconds after typing stops**, when its field loses focus, and before leaving the page, signing or voiding; never on a timer. Only the changed fields are sent; a save that changes nothing is not sent. Each note shows its state next to its label: "Saving…", "Saved at 10:42 AM", or "Not saved" with the reason and **Save again**. Leaving the page while a save is waiting or has failed asks first (`LeaveGuard`) and waits for the save. Text is kept exactly as typed (spaces included); blank sends `null`. | The guide, "Autosave": every save that changes something is audited, so saves are not made on a timer. |
| P10-9  | **"Someone else saved first"** (`409 VERSION_CONFLICT` on a save): the record is read again (one logged read, which the person caused), the notes the person did not touch take the newer text, the ones they did keep their text, and `ChangedMeanwhile` (src/lib) lists what changed elsewhere, marking the notes changed on both sides. Nothing is saved until they type again or press **Save again**. | The guide: "Reload it, show what changed, and let the user decide; do not overwrite blindly." The patient and appointment forms already work this way. |
| P10-10 | **`409 RECORD_FINALIZED`** (signed or voided meanwhile): autosave stops, the page shows the record read-only as it is now, and what the person had typed but not saved stays visible in a box "Not saved: this consultation was signed or voided" with a **Copy text** button and, with `encounters.sign`, **Add an amendment** (the text filled in). | The guide: "Stop autosaving, reload it read-only, and offer an amendment." |
| P10-11 | **Who sees which field:** `encounters.intake` edits the chief complaint and vital signs; `encounters.document` also the four notes, diagnoses and the practitioner (hand over); `encounters.sign` signs, amends and voids. A nurse sees the notes as text, never as disabled fields. A **403** on a save says "You cannot change this part of the consultation." and reads the permissions again. | The guide's permission table; AGENTS.md: hide what a role can never do, show read-only with a reason. |
| P10-12 | **Vital signs** are one form per set: blood pressure (systolic and diastolic together), heart rate, breathing rate, temperature (°C), oxygen saturation (%), weight (kg), height (cm), and **Measured at** (now, unless the person picks an earlier time today in the branch's zone). Metric units only (Q39). Each field is a labelled text field with its unit, `inputMode="decimal"`, and the API's limits checked before sending ("Temperature: 30.0 to 45.0 °C"); at least one measurement; no more than 20 sets. Numbers are sent as JSON numbers, parsed without floating-point arithmetic on the decimals (one decimal for temperature and height, two for weight). A set is removed with **Remove** and a confirmation, while a draft. Sent with an `Idempotency-Key` per set. | The guide, part B: "Limits refuse typing errors, not unusual patients." |
| P10-13 | **Diagnoses:** a list with **Add diagnosis** (description, required, at most 500; **ICD-10 code**, optional, checked for format, `J06.9` or `A90`, shown in capitals; **Primary diagnosis** checkbox), **Edit**, **Remove** (with confirmation) and **Make primary**. Marking one primary moves the flag, as the API does. At most 20. The ICD-10 field says "Optional. Code search comes later." until 5.5. | The guide, "Diagnoses". |
| P10-14 | **Hand over:** with `encounters.document`, **Change practitioner** in the header opens a practitioner picker (the directory's active practitioners); the change is a save (P10-3). The page then says that only the new practitioner can sign. | The guide, "Handing over". |
| P10-15 | **Sign:** the **Sign consultation** button is the page's primary action for the consultation's own practitioner with `encounters.sign`. Pending saves are flushed first. If the assessment is blank and there is no diagnosis, the button stays and says why ("Add an assessment or a diagnosis to sign."), never a bare disabled button. A confirmation names the patient and says "Signing cannot be undone. The record can then only be corrected with an amendment." For another practitioner's consultation the page says "Only {name} can sign this consultation." Answers: `200` → read-only, toast "Consultation signed."; `422 ENCOUNTER_INCOMPLETE` → the same reason as above; `403 NOT_ENCOUNTER_PRACTITIONER` → the "Only {name}" line, after reading the record again; `409 VERSION_CONFLICT` → P10-9, then the doctor reviews and signs again; `409 CONFLICT` → read again, already signed or voided. | The guide, "Sign". |
| P10-16 | **Amend** (signed consultations, `encounters.sign`): **Add an amendment** opens a dialog with **Correction** (at most 5 000) and **Reason** (at most 500, hint "For example: Patient corrected the history"), both required, with an `Idempotency-Key` per open dialog. Amendments are listed below the signed note, oldest first, each with author, date and time and reason, never merged into the note. | The guide, "Amend". |
| P10-17 | **Void** (drafts, `encounters.sign`): **Void consultation** (a danger secondary button) asks for a reason (required, at most 500, hint "For example: Started for the wrong patient") and confirms that the record is kept and the appointment stays checked in, so a new consultation can be started. | The guide, "Void". |
| P10-18 | **A patient's consultations** (patient page, `encounters.read`): a **Consultations** section that loads nothing until **Show consultations** is pressed (every load is logged), then lists newest first, 20 a page: date in the branch's zone, branch, practitioner, status (**In progress** for drafts), chief complaint, every diagnosis (primary first, with code) and "{n} amendments". **Show voided** adds voided ones. Each row opens the consultation. Also for an archived patient. Hidden entirely without `encounters.read`. | The guide, part E and "Changes to existing screens". |
| P10-19 | _Replaced by P10-26 to P10-29 (10.7)._ **Unsigned consultations** (`/consultations`): drafts of one practitioner (`GET /encounters?practitionerMembershipId=&status=draft`, not logged), starting on the signed-in person's own when they are a practitioner, else on "Choose a practitioner". Rows: patient, started (date and time), practitioner; each opens the consultation. No clinical text. | The guide: "My unsigned consultations"; nurses help doctors close their drafts. |
| P10-20 | **The appointment page** shows a **Consultation** line for people with `encounters.read`: **Open consultation** when `GET /encounters?appointmentId=` finds one (not logged), or **Start consultation** (P10-5) when it is checked in and the person has `encounters.intake`. The day view shows **Start consultation** on checked-in rows without asking per row whether one exists: the start page decides (P10-5). | One request per opened appointment; never one per row. |
| P10-21 | **Privacy rules for clinical text:** never in the address, a page title, a toast, a log, an error report or browser storage; toasts say "Consultation signed.", never content. Clinical text is never put in the query cache of a list. The inactivity sign-out (Phase 3, not built yet) must flush or discard pending saves before signing out; until it exists, a shared computer relies on the server draft. | plan.md §11 Privacy; the guide: "the server-side draft is the copy". |
| P10-22 | **Not built here:** prescriptions and the ICD-10 code search (backend 5.5; 10.8 onward), printing a consultation note (Q40), attachments and dangerous-drug prescriptions (not planned by the backend), a reminder for drafts left unsigned and backdated consultations (backend TODO-LATER L-33, L-34), a consultation without an appointment (Q38), the queue (Phase 11). | Not in the API, or a later phase. |
| P10-23 | **A "Past consultations" section on the consultation page**, below **Allergies**, for every status of the open record. It reads nothing until **Show past consultations** is pressed (P10-2), then lists the patient's consultations with `GET /patients/:patientId/encounters`, newest first, **5 a page**, voided ones left out. Each entry: date and time in its branch's zone, branch, practitioner, status, chief complaint, diagnoses (primary first), amendment count. The open record is in the API's list: it shows as one line, **This consultation**, with nothing to open, so the page counts stay true. When it is the only one: "No past consultations". **Hide** closes the section without forgetting what was read, so showing it again reads nothing. | A doctor needs earlier visits while writing today's. Five keeps today's note close. |
| P10-24 | **A past record is read in place:** **View** on an entry opens it under the entry (one open at a time), read-only: chief complaint, vital signs, the four notes, diagnoses, amendments, signature, in its own branch's zone. It is `GET /encounters/:id`, **logged**, made only when **View** is pressed; **Hide record** drops it, and viewing it again reads and logs again (P10-2). No link leaves the page, nothing in it can be edited, signed or amended, and it never touches the open record's autosave or write queue (Q41). | The note stays on the page, with no dialog trapping the focus; leaving would hide what is being written. |
| P10-25 | **Privacy and accessibility of the past record:** nothing of it is kept after it is hidden (`gcTime: 0`), copied into the open note, or put in the address or title. Its headings sit one level below the section's and name the visit ("Plan, 3 Nov 2026"), so no two regions on the page share a name. Focus moves to the opened record's heading, and back to **View** on **Hide record**. | One page now holds two records: they must not be confused. |
| P10-26 | **`/consultations` is headed "Consultations"** (tab title too), with tabs **Unsigned** (default), **Signed** and **Voided**, kept in the address (`?status=finalized` or `voided`). It replaces P10-19's single list of drafts. | Signed consultations can otherwise be found only through a patient or an appointment. |
| P10-27 | **Practitioner:** the picker gains **All practitioners** (`GET /encounters?status=` alone, which the API accepts). It starts on the person's own when they are a practitioner, else on **All practitioners**; the choice stays in the address (`?practitioner=<id>` or `all`) and across tabs (Q42). Without `directory.read` there is no picker: a practitioner sees their own, anyone else all. | Nurses and covering doctors look across practitioners. |
| P10-28 | **Pages:** every tab asks for 20 at a time with the pagination bar (`?page=`, back to 1 when the tab or practitioner changes), newest started first as the API sends them. Replaces the one page of 100. | Signed consultations only grow. |
| P10-29 | Rows stay **patient, patient number, started, practitioner**; each opens the consultation. No clinical text, not logged; opening one is. No search by patient or date (the API has neither: D-37). | The list endpoint carries no more. |

## 3. Start condition

- Phases 6, 7 and 9.0 to 9.5 are built (they are; Phase 9's end-to-end items are not written yet).
- `docs/openapi.json` has the 13 encounter operations (82 in all; copied from the backend). 10.0 regenerated `src/api/schema.d.ts` from it (`api:check` passes).
- Test data (backend `npm run db:seed:dev`, **run on the day of the test**): at Sunrise's Main branch, a nurse's **draft** for today's walk-in Lourdes Navarro (chief complaint, one set of vital signs) and a **signed** consultation for today's Angela Reyes (SOAP notes, two diagnoses, the primary coded `J06.9`, one amendment), which completed her appointment. Accounts: `doctor@sunrise.test` (writes, signs, amends), `nurse@sunrise.test` (intake only), `reception@sunrise.test` and `owner@sunrise.test` (no medical records).

## 4. What changes in existing code

| Area | Before this phase | Change (sub-phase) |
| ---- | ----------------- | ------------------ |
| `src/api/schema.d.ts` | 69 operations | Regenerated: 82 (`/encounters*`, `/patients/{patientId}/encounters`, `membershipId` on `GET /me`, three error codes) (10.0) |
| `src/api/errors.ts`, `error-messages.ts` | No consultation codes | `RECORD_FINALIZED`, `NOT_ENCOUNTER_PRACTITIONER`, `ENCOUNTER_INCOMPLETE`, worded with "practitioner" (P7-1) (10.0) |
| Session (`src/api/session/`) | `practitionerProfileId` | Adds `membershipId`, read at start, sign-in, reload and after a clinic switch (P10-4) (10.0) |
| Day view "My appointments" | Reads the practitioner profile for `membershipId` | Uses the session's `membershipId` (P10-4); plan 09 records it (10.0) |
| Shell navigation | Home, Appointments, Patients, Practitioners, … | Adds **Consultations** (`encounters.read`) after Appointments (10.5) |
| Appointment page, day view | Status buttons and Edit | **Start consultation** / **Open consultation** (P10-5, P10-20) (10.1, 10.5) |
| Patient page | Visits | **Consultations** section, loaded on request (P10-18) (10.5) |
| Consultation page | Only the open record | Adds **Past consultations** (10.6) |
| `/consultations` | Drafts of one practitioner, up to 100 | Status tabs, **All practitioners**, pages (10.7) |
| `useEncounterList` | Returns rows; asks only with an appointment or a practitioner; `pageSize=100` | Takes `page`, `pageSize` and status alone; returns rows and `meta`; its three callers follow (10.7) |
| `src/lib/permissions.ts` | Comment lists the keys routes require | Adds `encounters.read`, `.intake`, `.document`, `.sign` as routes and controls use them (10.1 to 10.4) |

## 5. Screens

All text in the English catalogue; forms use `FormErrorSummary` and keep what was typed on any failure; every date and time is in the consultation's branch zone.

### 10.1 Start a consultation and the consultation page (M1)

- `/consultations/new?appointment=<id>` (P10-5, P10-6): heading **Start a consultation**; patient, branch and time of the appointment; **Practitioner**; **Start consultation** (primary) and **Cancel** (back to the appointment).
- `/consultations/$encounterId` (P10-7), read-only in this sub-phase: header, allergies, chief complaint, vital signs, notes ("Not written yet" when empty), diagnoses, signature, amendments. `404` (unknown, or another clinic's) → "We could not find this consultation". `500` → the error with request id and **Try again** (P10-2).

### 10.2 Intake (M2)

On the consultation page while a draft: **Chief complaint** as a text area (at most 1 000) with autosave (P10-8, P10-9, P10-10); **Vital signs** with **Record vital signs** (the form of P10-12, in a dialog) and **Remove** on each set.

### 10.3 The doctor's note (M3)

**Subjective**, **Objective**, **Assessment**, **Plan** as text areas (each at most 20 000, with the character count shown only near the limit) with autosave; **Diagnoses** (P10-13); **Change practitioner** (P10-14).

### 10.4 Sign, amend, void (M4)

**Sign consultation** (P10-15); **Add an amendment** (P10-16); **Void consultation** (P10-17). After signing the page is read-only at once.

### 10.5 Reading records (M5)

The patient page's **Consultations** section (P10-18); `/consultations` (P10-19); the appointment page's **Consultation** line (P10-20); the navigation item (P10-1).

### 10.6 Past consultations while consulting (M7)

On `/consultations/$encounterId`, after **Allergies**: the **Past consultations** section (P10-23 to P10-25). The patient page's **Consultations** section (P10-18) and this one share how an entry is described (`use-consultation-history.tsx`, so they cannot drift); the open record's read-only sections are reused for the past record, with the heading level and visit date passed in.

### 10.7 Consultation lists by status (M8)

`/consultations` (P10-26 to P10-29): heading **Consultations**, **Practitioner**, tabs **Unsigned**, **Signed**, **Voided**, the rows and the pagination bar. Empty: "No unsigned consultations", "No signed consultations", "No voided consultations".

## 6. Code layout

```
src/features/consultations/
  api/          encounters.ts (useEncounter: deliberate reads, P10-2; useEncounterList (the
                not-logged lists); usePatientEncounters; useSaveEncounter; 10.1 onward add
                useStartEncounter and the other writes)
  write-queue.ts            one write at a time per consultation, each with the last version (+ spec)
  use-autosave.ts           one self-saving text field: the pause, blur, flush, one save at a time (+ spec)
  vital-sign-rules.ts       limits, decimals, units, number parsing without floats (+ spec)
  StatusLabel.tsx           In progress, Signed, Voided
  vital-signs-display.ts    a set of measurements, shown with units and spoken in words (+ spec)
  start/        StartConsultationPage
  record/       ConsultationPage (header, waits for the branch's zone), RecordSections
                (allergies, chief complaint, vital signs, notes, diagnoses, amendments),
                ConsultationNotFound, use-consultation-writes.ts (the queue of one open record,
                "someone else saved first", signed meanwhile), AutosavedField (one text that
                saves itself: the chief complaint and each note), ChangedElsewhere, NotSavedBox
  intake/       VitalSignsIntake (the list with Remove), VitalSignsDialog
  note/         SoapNotes, DiagnosesEditor, DiagnosisDialog, HandOver
  signing/      SignButton, AmendDialog, VoidDialog
  lists/        ConsultationsPage, PatientConsultations, AppointmentConsultation,
                PastConsultations, PastRecord, use-consultation-history.tsx (shared entries)
src/routes/_app/_clinic/consultations.tsx       the encounters.read gate
src/routes/_app/_clinic/consultations/  index.tsx, new.tsx, $encounterId.tsx
tests/e2e/consultations.spec.ts            reads the seeded records; refusals; cross-clinic
tests/e2e/consultation-writing.spec.ts     every change, in a clinic the spec creates
```

## 7. Backend endpoints

All available (backend 5.4):

| Call | Permission | Used by |
| ---- | ---------- | ------- |
| `GET /encounters?appointmentId=` / `?practitionerMembershipId=&status=draft` (not logged) | `encounters.read` | 10.1, 10.5 |
| `POST /encounters` (`Idempotency-Key`) | `encounters.intake` | 10.1 |
| `GET /encounters/:encounterId` (**logged**) | `encounters.read` | 10.1 to 10.4 |
| `PATCH /encounters/:encounterId` (chief complaint / notes and practitioner) | `encounters.intake` / `encounters.document` | 10.2, 10.3 |
| `POST /encounters/:id/vital-signs` (`Idempotency-Key`), `DELETE …/vital-signs/:vitalSignsId` | `encounters.intake` | 10.2 |
| `POST /encounters/:id/diagnoses`, `PATCH`/`DELETE …/diagnoses/:diagnosisId` | `encounters.document` | 10.3 |
| `POST /encounters/:id/sign`, `…/void`, `…/amendments` (`Idempotency-Key`) | `encounters.sign` | 10.4 |
| `GET /patients/:patientId/encounters?includeVoided=` (**logged**) | `encounters.read` | 10.5 |
| `GET /patients/:patientId/encounters` and `GET /encounters/:encounterId` (**logged**), from the consultation page | `encounters.read` | 10.6 |
| `GET /encounters?status=&practitionerMembershipId=&page=&pageSize=` | `encounters.read` | 10.7 |
| `GET /patients/:patientId` (allergies, not logged) | `patients.read` | 10.1 |
| `GET /appointments/:appointmentId`, `GET /directory?practitionersOnly=true`, `GET /branches`, `GET /tenant` | `appointments.read`, `directory.read`, … | 10.1, 10.3 |
| `GET /me` (`permissions`, `membershipId`, `practitionerProfileId`) | signed in | 10.0 |

**Not available, so not built:** P10-22.

## 8. Milestones and their tests (tests first in each)

Every component spec includes axe; every e2e page calls `expectNoAxeViolations`. Specs run in New York time, and the date and time specs also in the Manila pass. A spec that opens a record also checks how many logged reads it caused.

### M0: Foundations (10.0)

- `api:check` passes after the regeneration; the existing suite stays green.
- `error-messages.spec.ts`: the three new codes have their own messages, never "doctor".
- Session specs: `membershipId` at start, sign-in, reload and after a clinic switch (and `null` when the read fails); **My appointments** sends it without reading the practitioner profile.
- `encounters.ts` specs: the record read is keyed by clinic and id, not refetched on focus, not retried, not kept; a write's answer replaces the record without another read; the lists send their filters; a clinic switch never shows the other clinic's records.
- `write-queue.spec.ts`: writes leave in the order made, one at a time, each with the version of the answer before it; a failure stops the queue and hands back what was waiting; two consultations do not wait for each other.

### M1: Start and the consultation page (10.1)

- `routes.spec.tsx`: no **Consultations** item and "no access" without `encounters.read` (receptionist, owner), asking for nothing; `/consultations/new` without `encounters.intake` shows "no access".
- `StartConsultationPage.spec.tsx`: an existing consultation opens instead of starting another; a voided one does not count; the practitioner starts on the appointment's and can change; the body, key and opened clinic; a double press starts one; every refusal of P10-6; a non-checked-in appointment cannot be started.
- `AppointmentPage.spec.tsx` / `DayViewPage.spec.tsx`: **Start consultation** only on checked-in appointments and only with `encounters.intake`.
- `ConsultationPage.spec.tsx`: every part of a draft, a signed and a voided record; age on the branch's today; allergies; one logged read on opening, none on focus; `404`; `500` with **Try again** and no retry by itself; tab title "Consultation".

### M2: Intake (10.2)

- `use-autosave.spec.ts` (fake timers): saves 3 seconds after the last keystroke, on blur and on flush; sends only changed fields; nothing for no change; a failure keeps the text and saves nothing by itself until **Save again** or more typing; one save at a time.
- `vital-sign-rules.spec.ts`: each limit at, just inside and just outside; one decimal for temperature and height, two for weight; systolic above diastolic, both or neither; at least one measurement; numbers without float error (`37.2` stays `37.2`); BMI shown as the API sends it.
- `VitalSignsDialog.spec.tsx`: the request body and key; **Measured at** in the branch's zone, not in the future; the 20-set limit; field errors from the API under their fields; **Remove** asks first.
- `AutosavedField.spec.tsx` (the chief complaint): a nurse can save it and sees the notes as text only; 1 000 and 1 001 characters.

### M3: The doctor's note (10.3)

- `SoapNotes.spec.tsx`: each note saves on its own; `VERSION_CONFLICT` keeps the person's notes, takes the others, lists the changes and saves nothing by itself; `RECORD_FINALIZED` stops autosave and shows the **Not saved** box with the typed text; leaving with a pending save asks and waits; 20 000 and 20 001 characters; text saved exactly as typed.
- `Diagnoses.spec.tsx`: add, edit, remove, make primary; ICD-10 format (`J06.9`, `A90`, `j06.9` sent and shown in capitals; `J6`, `06.9` refused); description 500/501; the 20 limit.
- `HandOver.spec.tsx`: the picker offers active practitioners; the change is queued as a save; the page then names the new signer.

### M4: Sign, amend, void (10.4)

- `SignButton.spec.tsx`: only the own practitioner with `encounters.sign` sees it; the reason when incomplete; saves are flushed first; the confirmation; each answer of P10-15.
- `AmendDialog.spec.tsx`: both fields required; 5 000/5 001 and 500/501; the key per open dialog; a double press adds one; amendments listed with author and time.
- `VoidDialog.spec.tsx`: reason required; drafts only; the record shown voided with its reason afterwards.

### M5: Reading records (10.5)

- `PatientConsultations.spec.tsx`: hidden without `encounters.read`; **no request until Show consultations**; rows with diagnoses (primary first), "In progress" for drafts, amendment count; **Show voided**; pagination; an archived patient.
- `UnsignedConsultationsPage.spec.tsx` (replaced by `ConsultationsPage.spec.tsx` in 10.7): starts on my own drafts when I am a practitioner, else on "Choose a practitioner"; no clinical text; rows open the consultation.
- `AppointmentPage.spec.tsx`: **Open consultation** when one exists; none of it without `encounters.read`.

### M6: End-to-end (real API, after M0 to M5)

Chromium, serial, in two files. `tests/e2e/consultations.spec.ts` only **reads** Sunrise's seeded records; `tests/e2e/consultation-writing.spec.ts` makes every change in an **e2e clinic created through the platform admin** (a branch, the owner as a practitioner, a nurse invited, a patient, a checked-in walk-in), never in Sunrise. The seed must have run today.

1. `reception@sunrise.test` and `owner@sunrise.test`: no **Consultations** item, no **Start consultation**, no section on the patient page; a typed consultation address shows "no access"; a direct `GET /encounters/:id` with their token answers `403`.
2. `nurse@sunrise.test`: opens Lourdes Navarro's draft, adds vital signs, edits the chief complaint; sees the notes as text; no **Sign**.
3. `doctor@sunrise.test`: Angela Reyes's signed record with its diagnoses and amendment; her appointment shows **Completed** with **Open consultation**.
4. The e2e clinic: start from the walk-in (a second press opens the same one); intake; notes saved by autosave and still there after a reload; the same consultation edited in a second tab → "someone else saved first"; diagnoses; sign → read-only and the appointment completed; an amendment; void another draft and start a new one for its appointment.
5. Cross-clinic: a Sunrise consultation's address opened as Lakeside's owner and as `multi@doctayo.test` in Lakeside → "We could not find this consultation".
6. axe on every consultation page at 1280 px and 360 px; no sideways scrolling.

### M7: Past consultations while consulting (10.6)

- `PastConsultations.spec.tsx`: **no history request until Show past consultations**; entries with diagnoses (primary first) and amendment count, newest first, 5 a page; **This consultation** has no **View**; "No past consultations" when it is the only one; **Hide** then show again asks nothing; a failed read waits for **Try again**; absent without `encounters.read`.
- `PastRecord.spec.tsx`: **View** causes exactly one record read, in that record's branch zone; one open at a time; **Hide record** and **View** again reads again; read-only (no field or write button); `404` and `500` shown in place with the open note untouched; a nurse sees it too; axe with both records on the page, no duplicate region name; focus there and back.
- On the consultation page: text typed in today's note survives showing, viewing and hiding, and still saves; a past read never changes the open record's version; a clinic switch shows nothing of the other clinic.
- `PatientConsultations.spec.tsx` stays green after the entries are shared.

### M8: Consultation lists by status (10.7)

- `encounters.ts` specs: status alone, status with practitioner, `page` and `pageSize`, `meta` returned; nothing asked with no filter. The appointment line and the start page still work.
- `ConsultationsPage.spec.tsx` (replaced `UnsignedConsultationsPage.spec.tsx`): each tab's request; own practitioner by default, else **All practitioners** (which sends no practitioner); the choice kept across tabs; page reset on a change; an empty state per tab; no clinical text; without `directory.read`; a clinic switch.
- `routes.spec.tsx`: `?status=`, `?practitioner=` and `?page=` kept when usable and dropped otherwise; still "no access" without `encounters.read`.

Both add to M6: the doctor views Angela Reyes's signed consultation from a new draft of hers in the e2e clinic (its own patient and records, not Sunrise's), checks one audit row per view, and finds the signed one under **Signed**.

**Acceptance (10.6, 10.7):** §9's checks; no history or past record read without the press that asks for it; today's note never lost or changed by reading the past.

## 9. Acceptance criteria

- Every milestone's specs pass (New York and Manila runs), plus lint, format check, typecheck, `api:check`, `tokens:check`, `i18n:extract` with no missing message, `build`. Each new route chunk stays under 100 kB gzip.
- The M6 e2e passes against the real API on Chromium (Firefox and WebKit in Docker).
- No clinical text in browser storage, an address, a page title, a toast or a log; no record read the person did not cause; no write sent while another for the same consultation is in flight.
- `plan.md` (§0, §3, §5.2, §5.5, §10, §12, §15), this plan's "As Built", plan 09 (P9-7) and `AGENTS.md` (if a pattern is added) match the code.

## 10. Accessibility and UX notes

- One primary action per screen: **Start consultation** on the start page; **Sign consultation** for the signer on a draft; **Add an amendment** for a signer on a signed record; none for others.
- Autosave states are text next to each note and announced politely ("Saved at 10:42 AM"), never colour alone; **Not saved** is said in the same polite status, with its reason and **Save again**.
- Text areas grow with their text; no fixed small boxes for clinical notes. At 320 px each part is one column.
- Vital signs are read as words with units ("Blood pressure 120 over 80 millimetres of mercury").
- Dialogs use `useReturnFocus` and start on the safe choice; signing and voiding say they cannot be undone.

## 11. Open questions

Decided by the product owner (2026-11-29): the default of each.

- **Q37:** Where does **Consultations** go in the navigation, and what does it open? **After Appointments, opening Unsigned consultations.**
- **Q38:** May a doctor start a consultation **without an appointment** (the API allows it), for example a patient seen in a corridor? **Not in this phase:** every consultation starts from a checked-in appointment or walk-in.
- **Q39:** Are vital signs always entered in **metric units** (°C, kg, cm)? **Yes**, no conversion from °F, lb or inches.
- **Q40:** Should a signed consultation note be **printable** (for referrals or the patient)? **Not in this phase**; printing comes with prescriptions (backend 5.5, Q15b).

Decided for 10.6 and 10.7 by starting them (the default of each):

- **Q41 (decided 2026-12-01):** How should a past consultation open while writing? **In place, under its entry** (P10-24). Alternative: a side panel, which covers part of the note and blocks typing while open.
- **Q42 (decided 2026-12-01):** May the list show **all practitioners'** consultations (names of patients, no clinical text) to anyone with `encounters.read`? **Yes**; the API already allows it.

Backend request: **D-37** (optional, P10-29): date and patient filters on `GET /encounters`, to search a long list of signed consultations.

Backend request: **D-36** (optional, P10-20): the consultation of each appointment in `GET /appointments` rows (its id and status), so the day view can show **Open consultation** and "In progress" without one request per row.

## As Built

### 10.0 Foundations (2026-11-29)

Built as planned (P10-2 to P10-4, §4's 10.0 rows and the tests of M0), with these differences, which the plan body above already describes or which are recorded here:

- **Only the first write hook:** `useSaveEncounter` (the save, whose answer replaces the record without a read). The other writes and `useStartEncounter` come with the sub-phases that use them.
- **`useEncounterList`** sends `pageSize=100` only for a practitioner's list and asks nothing without a filter (the API requires one). It is not logged, so it follows the ordinary query rules.
- **`usePatientEncounters`** takes `enabled`, so the patient page can wait for **Show consultations** (P10-18); like the record, it is not re-read, not retried and not kept.
- **The write queue** (`write-queue.ts`) is plain code, one instance per consultation: `push`, `restart` after the record is read again, `version`, `isStopped`, `isBusy`. Waiting writes behind a failure reject with `WriteNotSent`; nothing uses it on a screen yet.
- **`membershipId`** is a required field of the signed-in session, like `practitionerProfileId`: every spec that builds a session gained it. A clinic switch clears both at once and reads `GET /me` again for both.
- **My appointments (P9-7):** offered when the session has both a profile and a membership, and sends the session's membership; the profile is still read, only to list the person's branches first. A failed profile read no longer hides the button.
- **No screen changed** except that one button's source.
- **Files:** `src/api/` (`schema.d.ts`, `errors.ts`, `error-messages.ts`, `session/session.ts`, `session/session-store.ts`), `features/consultations/` (`api/encounters.ts`, `write-queue.ts`), `features/appointments/view/` (`use-view-choice.ts`, `ViewFilters.tsx`), `src/test/encounters.ts`, the message catalogues, and the session field in the specs.

Verified (2026-11-29): the new specs failed first for the expected reason; 145 Vitest files, 2266 specs pass (New York) and the Manila pass (639 for `src/lib`, `src/test`, `src/api`, appointments and consultations); lint, format check, typecheck, `api:check`, `tokens:check` and `build` pass; every string is in the catalogue. `size` still fails as before: startup JavaScript 242.7 kB gzip (242.4 after 9.5; budget 170 kB).

Not verified: anything against the real API (the hooks are covered by mocked specs only, and `membershipId` from the real `GET /me` was not seen); no e2e run.

### 10.1 Start a consultation and the consultation page (2026-11-29)

Built as planned (P10-1's start and record routes, P10-5 to P10-7, P10-20's **Start consultation**, the screens of §5 and the tests of M1), with these differences, which the plan body above already describes or which are recorded here:

- **Start consultation** is a link on a checked-in appointment's row and page, for anyone with `encounters.intake`, even without `appointments.manage`. **Open consultation** on the appointment page came with 10.5.
- **Starting reads the new record once** when it opens (`gcTime: 0` drops the answer before the page mounts): opening it is what the person asked for. Measured in a faked-API browser check: one logged read. The start page is replaced in the history, so Back returns to the appointment.
- **The start page waits** for the appointment's consultations before showing the form, so one that already exists opens without the form flashing. It also needs `appointments.read` and `directory.read`; without them it says why.
- **Refusals (P10-6):** a refused branch says "This branch is closed."; a `404` and any other failure go through `SaveFailure`. A refused practitioner is cleared and the pickers are read again.
- **The consultation page:** without `patients.read` the allergies section is left out; a failed allergies read says to check the patient record. A measurement taken on another day than the consultation started shows its date. The BMI is read out once (shown and spoken alike).
- **Until 10.5** `/consultations` alone was an empty page, there was no **Consultations** navigation item, and a consultation page marked **Appointments** as current (10.5 changed all three). "We could not find this consultation" links to **Appointments**.
- **Files:** `features/consultations/` (`start/`, `record/`, `StatusLabel.tsx`, `vital-signs-display.ts`, `api/encounters.ts` with `useStartEncounter`), routes `_clinic/consultations.tsx` and `_clinic/consultations/` (`new.tsx`, `$encounterId.tsx`), `features/appointments/` (`actions/AppointmentButtons.tsx`, `day/DayList.tsx`), `features/shell/AuthenticatedShell.tsx`, `src/lib/permissions.ts`, `src/test/encounters.ts`.

Verified (2026-11-29): the new specs failed first for the expected reason; 148 Vitest files, 2306 specs pass (New York) and the Manila pass (674 for `src/lib`, `src/test`, `src/api`, appointments and consultations); lint, format check, typecheck, `api:check`, `tokens:check` and `build` pass; every string is in the catalogue. The route chunks are about 3.5 kB and 3.0 kB gzip. `size` still fails: startup JavaScript 246.5 kB gzip (242.7 after 10.0), most of it the message catalogue, which loads at startup and gained about 50 messages.

A temporary Chromium check of the built app **with faked API answers** (not committed) passed at 1280 and 360 px: from a checked-in walk-in's page to the start page, then to a signed record with vital signs, diagnoses and an amendment, one logged read, Back to the appointment, with no axe or Content-Security-Policy violation and no sideways scrolling.

Not verified: anything against the real API (seeded records, real refusals, the audit log); Firefox and WebKit; manual screen-reader and zoom checks.

### 10.2 Intake (2026-11-30)

Built as planned (§5's 10.2, P10-8 to P10-12 for the chief complaint and vital signs, and the tests of M2), with these differences, which the plan body above already describes or which are recorded here:

- **Where things live:** `use-autosave.ts` sits at the feature's root, not in `note/`: the chief complaint uses it first and the four notes will (10.3). `NotSavedBox` and the conflict list (`ChangedElsewhere`) are in `record/`, beside `use-consultation-writes.ts`, which holds the write queue of the open record and is used by every editor. The chief complaint is an `AutosavedField` (`record/`, shared with the four notes since 10.3; `ChiefComplaint` is the read-only section); the list with **Remove** is `VitalSignsIntake`.
- **The save state** under the field: "Saving…", "Saved at 10:42 AM" (the branch's zone), or "Not saved" with the reason and **Save again** (not **Try again** or **Save now**), the words `ChangedMeanwhile` already uses ("press Save again"). The state is one polite status line, "Not saved" included (the plan had an alert for it). Nothing is said while typing before the pause.
- **One queue per open record:** a failure other than `VERSION_CONFLICT` or `RECORD_FINALIZED` changed nothing on the server, so the queue goes on at once with the same version. After `VERSION_CONFLICT` the record is read again (one logged read), the chief complaint keeps what the person typed if they changed it, and the list names what changed elsewhere: the five texts, the number of vital-sign sets and diagnoses, and the practitioner. If that read fails, the page shows the error with **Try again**. Vital signs and their removal carry no `version` in the API but move it on, so they go through the same queue.
- **Signed or voided meanwhile (P10-10):** the record is read again and shown read-only; the **Not saved** box shows the chief complaint or the vital signs that were not saved, with **Copy text**. **Add an amendment** in it came with 10.4.
- **Leaving the page:** `LeaveGuard` gained `beforeLeaving`, so leaving first waits for the save in progress and asks only if something is still not saved (or the **Not saved** box is shown). Closing the tab cannot wait, so it asks while anything is unsaved.
- **The vital-signs form:** every field is optional (no "(optional)" marker on each; the dialog says "leave the rest empty"), and blood pressure is one group of two fields. **Measured at** is **Now** (no `measuredAt` sent: the server's time) or **Earlier today** with an hour, minute and AM/PM. No hints with the limits: each limit is said when it is broken, for example "Enter 30.0 to 45.0 °C.". At 20 sets the button gives way to "A consultation can have at most 20 sets of vital signs.", which is also said when the server answers `409 CONFLICT`. **Remove** asks first; a failed removal stays on the page until dismissed.
- **Files:** `features/consultations/` (`use-autosave.ts`, `vital-sign-rules.ts`, `api/encounters.ts` with `useRecordVitalSigns` and `useRemoveVitalSigns`, `intake/`, `record/` (`AutosavedField.tsx`, `ConsultationPage.tsx`, `RecordSections.tsx`, `use-consultation-writes.ts`, `ChangedElsewhere.tsx`, `NotSavedBox.tsx`)), `src/lib/leave-guard.tsx`, `src/test/consultation-page.tsx` (the page's spec setup), and the message catalogues.

Verified (2026-11-30): the new specs failed first for the expected reason; 152 Vitest files, 2359 specs pass (New York) and the Manila pass (727 for `src/lib`, `src/test`, `src/api`, appointments and consultations); lint, format check, typecheck, `api:check`, `tokens:check` and `build` pass; every string is in the catalogue. The consultation page chunk is 8.2 kB gzip. `size` still fails: startup JavaScript 248.8 kB gzip (246.5 after 10.1), the message catalogue again.

Not verified: anything against the real API (real saves, refusals and the audit log); no browser check of 10.2 (not even with faked answers); Firefox and WebKit; manual screen-reader and zoom checks.

### 10.3 The doctor's note (2026-11-30)

Built as planned (§5's 10.3, P10-8 to P10-11, P10-13, P10-14 and the tests of M3), with these differences, which the plan body above already describes or which are recorded here:

- **One self-saving field for every text:** the chief complaint editor of 10.2 became `record/AutosavedField.tsx`, used for the chief complaint (intake) and the four notes (`encounters.document`, `note/SoapNotes.tsx`). Each note saves on its own and sends only its field. The notes are limited to 20 000 characters by the field itself (a longer paste is cut at 20 000), and the count appears from 18 000: `TextArea` gained `countFrom` (spec and story added). Each note has a hint ("What the patient reports.", "What you find on examination.", "Your diagnosis or impression.", "Treatment, advice and follow-up.").
- **Signed or voided meanwhile:** the **Not saved** box now holds every field with unsaved text at that moment (each self-saving field reports its own), plus a vital-signs set or diagnosis whose save was refused, not only the field whose save failed.
- **Diagnoses** (`DiagnosesEditor`, `DiagnosisDialog`): **Edit**, **Make primary** (only on those that are not) and **Remove** (asks first) on each, **Add diagnosis** below; their names add the description for screen readers ("Make primary for Dehydration, mild"). The ICD-10 field has no "(optional)" marker, as its hint already says "Optional. Code search comes later."; it accepts a letter, two digits and an optional dot with up to four letters or digits, and is sent in capitals. An edit sends only what changed (an emptied code as `null`); an edit that changes nothing sends nothing. The description is trimmed. `POST …/diagnoses` takes no `Idempotency-Key` in the API, so a double press is stopped on the page. At 20 the button gives way to "A consultation can have at most 20 diagnoses.", also said on `409 CONFLICT`. A failed change says "The diagnoses were not changed." with the reason, until dismissed.
- **Hand over** (`HandOver`): **Change practitioner** under the header, for `encounters.document` with `directory.read`. The dialog starts on the current practitioner, offers active practitioners (those at the branch first, as when starting), asks for another one, and saves through the queue. Every draft now says "Only {name} can sign this consultation." under the header, so the new signer is named at once.
- **The hooks:** `useAddDiagnosis`, `useChangeDiagnosis`, `useRemoveDiagnosis`; every write hook puts its answer in place of the record through one helper (`useReplaceRecord`).
- **Leaving the page** is now covered on the consultation page itself (`SoapNotes.spec.tsx` renders it in a router): it waits for the note being typed, and asks when its save failed.
- **Files:** `features/consultations/` (`note/`, `record/` (`AutosavedField.tsx` replacing `intake/ChiefComplaintEditor.tsx`, `ConsultationPage.tsx`, `RecordSections.tsx`, `use-consultation-writes.ts`, `ChangedElsewhere.tsx`), `use-autosave.ts` (`unsavedText`), `api/encounters.ts`), `src/design-system/components/text-fields.tsx` (+ spec, story), `src/test/consultation-page.tsx` (`DOCTOR`), and the message catalogues.

Verified (2026-11-30): the new specs failed first for the expected reason; 155 Vitest files, 2389 specs pass (New York) and the Manila pass (754 for `src/lib`, `src/test`, `src/api`, appointments and consultations); lint, format check, typecheck, `api:check`, `tokens:check`, `build` and `storybook:build` pass; every string is in the catalogue. The consultation page chunk is 10.0 kB gzip. `size` still fails: startup JavaScript 249.9 kB gzip (248.8 after 10.2), the message catalogue again.

Not verified: anything against the real API (real saves, diagnoses, hand-over and refusals, the audit log); no browser check of 10.2 or 10.3 (not even with faked answers); Firefox and WebKit; manual screen-reader and zoom checks.

### 10.4 Sign, amend, void (2026-11-30)

Built as planned (§5's 10.4, P10-10's **Add an amendment**, P10-15 to P10-17 and the tests of M4), with these differences, which the plan body above already describes or which are recorded here:

- **Where the buttons are:** below the record, for drafts and people with `encounters.sign`: **Sign consultation** (primary, only for the consultation's own practitioner, the session's `membershipId`) and **Void consultation** (danger secondary, for anyone who signs). **Add an amendment** sits in the **Amendments** section, which a signed record now shows to those who may amend even before the first amendment.
- **Sign:** when the assessment is blank and there is no diagnosis the button stays, marked unavailable, with "Add an assessment or a diagnosis to sign." beside it, and pressing it does nothing. Pressing it saves what is being typed first; if something still could not be saved, it says "Some of what you typed is not saved. Save it again before signing." and does not ask. The confirmation's button is **Sign**. `VERSION_CONFLICT`, `CONFLICT` and `NOT_ENCOUNTER_PRACTITIONER` read the record again (one logged read) and the page then shows what changed, the signed or voided record, or "Only {name} can sign this consultation." (shown under the header on every draft since 10.3). `ENCOUNTER_INCOMPLETE` and any other refusal say why above the button until dismissed. Signing asks again for the appointments and the consultation lists the app keeps (its appointment is now completed).
- **Void:** the dialog is the confirmation (no second question). The reason is trimmed and checked (required, at most 500). What is being typed is saved first. `CONFLICT`, `VERSION_CONFLICT` and `RECORD_FINALIZED` close the dialog: the record is read again and the page shows it as it is. A toast says "Consultation voided."; voiding asks again for the consultation lists.
- **Amend:** it carries no version, so it does not wait in the write queue (which stays stopped once a record turns out signed during the visit). The correction is sent as typed, cut at 5 000 characters by the field (its count shows); the reason is trimmed and checked (required, at most 500). `409 CONFLICT` says "Only a signed consultation can be amended."; a toast says "Amendment added.". From the **Not saved** box, **Add an amendment** opens the dialog with the box's text (each label, then its text).
- **The writes hook** treats a refusal that means the record changed as one rule: the record is read again, and if it is no longer a draft the queue stays stopped and what was typed goes to the **Not saved** box.
- **Not written first:** the spec for "Some of what you typed is not saved" was added after the code; it was checked to fail with the guard removed.
- **Files:** `features/consultations/` (`signing/` with `SignButton`, `VoidDialog`, `AmendDialog` and their specs, `api/encounters.ts` with `useSignEncounter`, `useVoidEncounter`, `useAddAmendment`, `record/` (`ConsultationPage.tsx`, `RecordSections.tsx`, `NotSavedBox.tsx`, `use-consultation-writes.ts`)), `src/test/consultation-page.tsx` (`signInAsItsPractitioner`), and the message catalogues.

Verified (2026-11-30): the new specs failed first for the expected reason (except the one above); 158 Vitest files, 2411 specs pass (New York) and the Manila pass (776 for `src/lib`, `src/test`, `src/api`, appointments and consultations); lint, format check, typecheck, `api:check`, `tokens:check` and `build` pass; every string is in the catalogue. The consultation page chunk is 11.3 kB gzip. `size` still fails: startup JavaScript 250.8 kB gzip (249.9 after 10.3), the message catalogue again.

Not verified: anything against the real API (real signing, the appointment becoming completed, voiding, amendments, refusals, the audit log); no browser check of 10.2 to 10.4 (not even with faked answers); Firefox and WebKit; manual screen-reader and zoom checks.

### 10.5 Reading records (2026-11-30)

Built as planned (P10-1's navigation item and `/consultations`, P10-18 to P10-20 and the tests of M5), with these differences, which the plan body above already describes or which are recorded here:

- **Navigation:** **Consultations** (clipboard icon) right after Appointments, shown with `encounters.read`; it is the current item on every `/consultations` page, the consultation page included.
- **A patient's consultations** (`lists/PatientConsultations`, last on the patient page, after Visits): before **Show consultations** the section says that opening them is recorded in the clinic's audit log. Then cards, newest first, 20 a page: the start date and time in the branch's zone (a link to the consultation; "Time not available" when the zone is not known), the branch (with its zone when it differs from the clinic's), the practitioner, the status, the chief complaint, each diagnosis as a line ("… (J06.9), primary" for the primary), and "{n} amendments" (or "None"). **Show voided** is a checkbox and goes back to page 1. A failed read shows **Try again** and reads again only when pressed. The history is read with the branch list and the clinic's zone (not logged).
- **Unsigned consultations** (`/consultations`, `lists/UnsignedConsultationsPage`): the chosen practitioner is kept in the address (`?practitioner=<membershipId>`, dropped when it is not an id), so Back from a consultation returns to the same list. The rows name no branch, so their times are in the clinic's zone. The **Practitioner** picker lists active practitioners and needs `directory.read`; without it a practitioner still sees their own list, and anyone else is told why there is nothing to choose. Rows: patient (a link), patient number, started, practitioner. A practitioner's drafts are read up to the API's page of 100; more are not paged.
- **The appointment page:** a **Consultation** line for `encounters.read`: the status and **Open consultation** for the one it has (voided ones do not count), "Not started" otherwise, or "Could not be loaded. Reload the page to try again." **Start consultation** is hidden once one is known (`AppointmentButtons` gained `startOffered`); while the list loads it is still shown, and the start page opens an existing one anyway. Completed appointments already showed **Completed**.
- **Files:** `features/consultations/lists/` (three components and two specs), `routes/_app/_clinic/consultations/index.tsx`, `features/shell/AuthenticatedShell.tsx`, `features/patients/record/PatientPage.tsx`, `features/appointments/` (`record/AppointmentPage.tsx`, `actions/AppointmentButtons.tsx`), their specs and `src/app/routes.spec.tsx` (the current item is now **Consultations**), and the message catalogues.

Verified (2026-11-30): the new specs failed first for the expected reason; 160 Vitest files, 2429 specs pass (New York) and the Manila pass (942 for `src/lib`, `src/test`, `src/api`, appointments, consultations and patients); lint, format check, typecheck, `api:check`, `tokens:check` and `build` pass; every string is in the catalogue. The `/consultations` chunk is 1.2 kB gzip. `size` still fails: startup JavaScript 252.5 kB gzip (250.8 after 10.4).

Not verified: anything against the real API (the seeded records, the history and its audit rows, the drafts list, a completed appointment's consultation); no browser check of 10.2 to 10.5; Firefox and WebKit; manual screen-reader and zoom checks. M6 (end-to-end against the real API) is still to do.

### 10.6 Past consultations while consulting (2026-12-01)

Built as planned (P10-23 to P10-25, §5's 10.6 and the tests of M7; Q41's default), with these differences, which the plan body above already describes or which are recorded here:

- **Shared description, separate lists:** `lists/use-consultation-history.tsx` reads one page of the history and holds how each part of an entry is shown; the patient page draws it with the data table (its start a link), the consultation page with its own list (its start as text, and **View**), because a record opens under its entry.
- **Headings:** the past record has a level-3 heading, "Consultation of Nov 3, 2026" (it gets the focus), and its parts level-4 headings carrying the same date, through `PastVisit` in `record/RecordSections.tsx`. Its signature and "Times are in …" are shown; branch, practitioner and status stay in the entry above it.
- **One button per entry** opens and closes the record: **View** ("View the consultation of …"), then **Hide record** ("Hide record of …"), above the record, so the focus stays where it was pressed.
- **Pages:** the pagination bar appears only with more than five consultations, with 5, 10 or 20 a page; changing page or size closes the open record.
- **Hide past consultations** hides the section and keeps what is in it, an open record included, until the page is left; showing it again reads nothing.
- **A past record that cannot be read** says why under its entry; **Try again** only when a retry could help (not for "not found").
- **Files:** `features/consultations/lists/` (`PastConsultations.tsx`, `PastRecord.tsx`, `use-consultation-history.tsx`, `PatientConsultations.tsx`, two new specs), `record/` (`ConsultationPage.tsx`, `RecordSections.tsx`), `src/test/past-consultations.ts`, and the message catalogues.

Verified (2026-12-01): the new specs failed first for the expected reason; 162 Vitest files, 2444 specs pass (New York) and the Manila pass (957 for `src/lib`, `src/test`, `src/api`, appointments, consultations and patients); lint, format check, typecheck, `api:check`, `tokens:check` and `build` pass; every string is in the catalogue. The consultation page chunk is 12.2 kB gzip. `size` still fails: startup JavaScript 252.8 kB gzip (252.5 after 10.5).

Not verified: anything against the real API (the history, the past record and their audit rows); no browser check; Firefox and WebKit; manual screen-reader and zoom checks.

### 10.7 Consultation lists by status (2026-12-01)

Built as planned (P10-26 to P10-29, §5's 10.7 and the tests of M8; Q42's default), with these differences, which the plan body above already describes or which are recorded here:

- **Files:** `lists/UnsignedConsultationsPage.tsx` and its spec became `lists/ConsultationsPage.tsx` and its spec; `routes/_app/_clinic/consultations/index.tsx`, `api/encounters.ts` (`useEncounterList`), its callers `lists/AppointmentConsultation.tsx` and `start/StartConsultationPage.tsx`, `api/encounters.spec.tsx`, `src/app/routes.spec.tsx` and the message catalogues.
- **One line under the heading** for every tab: "Open one to read it, or to finish and sign an unsigned one."
- **A page past the last** (an address typed, or the last draft of a page signed) goes to the last page there is.
- **The page size** (20, 50 or 100) is kept while the page is open, not in the address; changing it goes to page 1.
- **The picker** always offers the practitioner the list is for: one no longer active is added by name, and one not in the directory reads "Chosen practitioner". Without `directory.read` a practitioner in the address is ignored.
- **The lists are tables** on a wide screen and cards on a narrow one, as before.

Verified (2026-12-01): the new specs failed first for the expected reason; 162 Vitest files, 2457 specs pass (New York) and the Manila pass (968 for `src/lib`, `src/test`, `src/api`, appointments, consultations and patients); lint, format check, typecheck, `api:check`, `tokens:check` and `build` pass; every string is in the catalogue. The `/consultations` chunk is 1.8 kB gzip. `size` still fails: startup JavaScript 253.0 kB gzip (252.8 after 10.6).

Not verified: anything against the real API (the lists by status, **All practitioners**, paging); no browser check; Firefox and WebKit; manual screen-reader and zoom checks. M6 (end-to-end against the real API) is still to do.

