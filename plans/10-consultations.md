# Phase 10: Consultations and medical records

Status: **in progress**: 10.0 and 10.1 built (2026-11-29), 10.2 to 10.5 built (2026-11-30), see "As Built"; the end-to-end milestone M6 passed on Chromium against the real API (2026-12-15, "As Built"). **10.6 (P10-23 to P10-25) and 10.7 (P10-26 to P10-29) were approved and built 2026-12-01.** **10.8 to 10.12, the patient's clinical summary (backend 5.4a, P10-30 to P10-46), were approved 2026-12-16 with the recommended answers to Q43 to Q49; 10.8 (2026-12-16) and 10.9 to 10.12 (2026-12-17) are built, see "As Built"; their end-to-end milestone M14 is not done.** **10.13 to 10.17, prescriptions (backend 5.5a to 5.5c, P10-47 to P10-64), were approved 2026-12-17 with the recommended answers to Q50 to Q56; 10.13 and 10.14 are built (2026-12-17, see "As Built"), 10.15, 10.16 and 10.17 (2026-12-17); their end-to-end milestone M20 passed on Chromium (2026-12-17). 10.14's printout took 3 pages for one medicine; its rework, 10.14a ([10-prescription-print.md](10-prescription-print.md)), is built (2026-12-17). M20 passed.** Written and **approved by the product owner** 2026-11-29, including every decision and the default answers to Q37 to Q40 (§11). Backend: **partly available**. Backend Phase 5, sub-phase **5.4 "Consultations"**, shipped: starting a consultation, intake and vital signs, the four SOAP notes with server-side autosave, diagnoses, sign, amend, void, the record and a patient's history ([docs/consultations-integration.md](../docs/consultations-integration.md), [docs/clinical-integration.md](../docs/clinical-integration.md) §5.4, [docs/error-codes.md](../docs/error-codes.md) "Phase 5.4 codes", `docs/openapi.json`, now **82 operations**, tag `encounters`). **Backend 5.4a (the clinical summary) and 5.5 (prescriptions, templates, signatures, the ICD-10 code search) are in this app's copy of the contract** since `npm run api:sync` of 2026-12-16 (105 operations; the 13 of the summary are used by 10.9 to 10.12). Prescriptions are planned here as 10.13 to 10.17 ([docs/prescriptions-integration.md](../docs/prescriptions-integration.md)); the ICD-10 code search is not planned (P10-64). Depends on Phase 6 (the patient page, the opened-clinic rule P6-4, `LeaveGuard`), Phase 7 (the directory and practitioner pickers) and Phase 9 (the appointment page, the day view, `useKeptForClinic`, `ChangedMeanwhile`).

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
| 10.8 Allergies leave the patient (built 2026-12-16) | M9 | everyone | The breaking change of backend 5.4a: no screen reads or sends `patient.allergies`; honest allergy sections until the summary arrives; the three error codes of backend 5.5 so the synced contract type-checks |
| 10.9 Clinical summary foundations (built 2026-12-17) | M10 | — | Summary types and hooks (one logged read when a section opens), partial dates, the "needs review" detector, the error mapping |
| 10.10 Reading the clinical summary (built 2026-12-17) | M11 | doctor, nurse (`encounters.read`) | The summary on the patient page and at the top of the consultation page: the three allergy states, severe allergies, moved allergies marked "needs review", conditions, medications, history |
| 10.11 Recording in the summary (built 2026-12-17) | M12 | doctor, nurse (`encounters.intake`); doctor (`encounters.document`) for conditions | Add allergy, medication, history; add condition; **No known allergies** |
| 10.12 Status changes in the summary (built 2026-12-17) | M13 | doctor (`encounters.document`) | No longer applies, resolved, stopped, entered in error; **Show entries entered in error** |
| 10.13 Writing the prescription (built 2026-12-17) | M15 | doctor (`encounters.document`); read-only for `encounters.read` | A **Prescription** section in the consultation: medicines in print order, notes, save and remove through the write queue; once signed, its number and issue time |
| 10.14 Printing (built 2026-12-17) | M16 | doctor, nurse (`encounters.read`) | **Print prescription**: a print page (one logged read), the sheet laid out from the API's data, sized by paper, drafts marked "not a valid prescription" |
| 10.14a One-page prescription print (built, [10-prescription-print.md](10-prescription-print.md)) | its own | doctor, nurse (`encounters.read`) | The sheet laid out to fit one page (doctor and clinic side by side, compact medicines, print type sizes), no blank or wrong-size pages, more complete pages only when needed |
| 10.15 Prescription settings (built) | M17 | the doctor themselves; owner, clinic admin (`practitioners.manage`) | Each doctor's template (header lines, footer note, hours, signature or hand line, paper) with a live specimen; the branch's phone on the branch form |
| 10.16 The doctor's signature (built) | M18 | the doctor themselves (`encounters.sign`); removing also `practitioners.manage` | **My signature**: draw or upload, password again, replace, remove; an admin removes a departed doctor's without seeing it |
| 10.17 Signing with a prescription (built) | M19 | doctor (`encounters.sign`) | The two new sign refusals lead to their fix; a warning before **Sign** when the signature or PRC number is missing |
| 10.18 to 10.22 Sharing a signed prescription (approved 2026-12-18, 10.18 to 10.22 built, M26 passed; [10-prescription-sharing.md](10-prescription-sharing.md)) | M21 to M26 | doctor, nurse (`encounters.read`); the public page: anyone with the link | **Share…** and **Download PDF**, **Email to patient**, **Share link**, the public page `/rx/$token`, the QR on the printout |

End-to-end runs for 10.0 to 10.7 are milestone M6; for the clinical summary (10.8 to 10.12), milestone M14 (planned); for prescriptions (10.13 to 10.17), milestone M20 (built); for sharing (10.18 to 10.22), milestone M26 (built).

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
| P10-7  | **The consultation page** shows, for everyone with `encounters.read`: a header (patient name and number, sex and age from `birthDate` on the branch's today, the branch, the practitioner who will sign, the status as icon and word: **In progress**, **Signed**, **Voided**, and when it started, in the branch's zone), the patient's **allergies** (read with `GET /patients/:patientId`, which is not a medical record and is not logged; _this part is replaced by P10-46 (planned, 10.8 and 10.10): allergies left the patient record in backend 5.4a and are read from the clinical summary, which is logged_), the chief complaint, the vital signs (oldest first, with BMI), the four notes, the diagnoses (primary first) and, once signed, who signed and when, then the amendments with author and time. What each person may change is editable for them while it is a draft; everything else is text. A voided consultation says why. | The guide, "The consultation"; allergies are checked before anything else (as on the patient page, Phase 6). |
| P10-8  | **Autosave:** a note saves **3 seconds after typing stops**, when its field loses focus, and before leaving the page, signing or voiding; never on a timer. Only the changed fields are sent; a save that changes nothing is not sent. Each note shows its state next to its label: "Saving…", "Saved at 10:42 AM", or "Not saved" with the reason and **Save again**. Leaving the page while a save is waiting or has failed asks first (`LeaveGuard`) and waits for the save. Text is kept exactly as typed (spaces included); blank sends `null`. | The guide, "Autosave": every save that changes something is audited, so saves are not made on a timer. |
| P10-9  | **"Someone else saved first"** (`409 VERSION_CONFLICT` on a save): the record is read again (one logged read, which the person caused), the notes the person did not touch take the newer text, the ones they did keep their text, and `ChangedMeanwhile` (src/lib) lists what changed elsewhere, marking the notes changed on both sides. Nothing is saved until they type again or press **Save again**. | The guide: "Reload it, show what changed, and let the user decide; do not overwrite blindly." The patient and appointment forms already work this way. |
| P10-10 | **`409 RECORD_FINALIZED`** (signed or voided meanwhile): autosave stops, the page shows the record read-only as it is now, and what the person had typed but not saved stays visible in a box "Not saved: this consultation was signed or voided" with a **Copy text** button and, with `encounters.sign`, **Add an amendment** (the text filled in). | The guide: "Stop autosaving, reload it read-only, and offer an amendment." |
| P10-11 | **Who sees which field:** `encounters.intake` edits the chief complaint and vital signs; `encounters.document` also the four notes, diagnoses and the practitioner (hand over); `encounters.sign` signs, amends and voids. A nurse sees the notes as text, never as disabled fields. A **403** on a save says "You cannot change this part of the consultation." and reads the permissions again. | The guide's permission table; AGENTS.md: hide what a role can never do, show read-only with a reason. |
| P10-12 | **Vital signs** are one form per set: blood pressure (systolic and diastolic together), heart rate, breathing rate, temperature (°C), oxygen saturation (%), weight (kg), height (cm), and **Measured at** (now, unless the person picks an earlier time today in the branch's zone). Metric units only (Q39). Each field is a labelled text field with its unit, `inputMode="decimal"`, and the API's limits checked before sending ("Temperature: 30.0 to 45.0 °C"); at least one measurement; no more than 20 sets. Numbers are sent as JSON numbers, parsed without floating-point arithmetic on the decimals (one decimal for temperature and height, two for weight). A set is removed with **Remove** and a confirmation, while a draft. Sent with an `Idempotency-Key` per set. | The guide, part B: "Limits refuse typing errors, not unusual patients." |
| P10-13 | **Diagnoses:** a list with **Add diagnosis** (description, required, at most 500; **ICD-10 code**, optional, checked for format (the API's, in `src/lib/icd10.ts`: `J06.9`, `A90`, and since 10.11 backend 5.5's wider shapes such as `C4A.0`), shown in capitals; **Primary diagnosis** checkbox), **Edit**, **Remove** (with confirmation) and **Make primary**. Marking one primary moves the flag, as the API does. At most 20. The ICD-10 field says "Optional. Code search comes later." until 5.5. | The guide, "Diagnoses". |
| P10-14 | **Hand over:** with `encounters.document`, **Change practitioner** in the header opens a practitioner picker (the directory's active practitioners); the change is a save (P10-3). The page then says that only the new practitioner can sign. | The guide, "Handing over". |
| P10-15 | **Sign:** the **Sign consultation** button is the page's primary action for the consultation's own practitioner with `encounters.sign`. Pending saves are flushed first. If the assessment is blank and there is no diagnosis, the button stays and says why ("Add an assessment or a diagnosis to sign."), never a bare disabled button. A confirmation names the patient and says "Signing cannot be undone. The record can then only be corrected with an amendment." For another practitioner's consultation the page says "Only {name} can sign this consultation." Answers: `200` → read-only, toast "Consultation signed."; `422 ENCOUNTER_INCOMPLETE` → the same reason as above; `403 NOT_ENCOUNTER_PRACTITIONER` → the "Only {name}" line, after reading the record again; `409 VERSION_CONFLICT` → P10-9, then the doctor reviews and signs again; `409 CONFLICT` → read again, already signed or voided. | The guide, "Sign". |
| P10-16 | **Amend** (signed consultations, `encounters.sign`): **Add an amendment** opens a dialog with **Correction** (at most 5 000) and **Reason** (at most 500, hint "For example: Patient corrected the history"), both required, with an `Idempotency-Key` per open dialog. Amendments are listed below the signed note, oldest first, each with author, date and time and reason, never merged into the note. | The guide, "Amend". |
| P10-17 | **Void** (drafts, `encounters.sign`): **Void consultation** (a danger secondary button) asks for a reason (required, at most 500, hint "For example: Started for the wrong patient") and confirms that the record is kept and the appointment stays checked in, so a new consultation can be started. | The guide, "Void". |
| P10-18 | **A patient's consultations** (patient page, `encounters.read`): a **Consultations** section that loads nothing until **Show consultations** is pressed (every load is logged), then lists newest first, 20 a page: date in the branch's zone, branch, practitioner, status (**In progress** for drafts), chief complaint, every diagnosis (primary first, with code) and "{n} amendments". **Show voided** adds voided ones. Each row opens the consultation. Also for an archived patient. Hidden entirely without `encounters.read`. | The guide, part E and "Changes to existing screens". |
| P10-19 | _Replaced by P10-26 to P10-29 (10.7)._ **Unsigned consultations** (`/consultations`): drafts of one practitioner (`GET /encounters?practitionerMembershipId=&status=draft`, not logged), starting on the signed-in person's own when they are a practitioner, else on "Choose a practitioner". Rows: patient, started (date and time), practitioner; each opens the consultation. No clinical text. | The guide: "My unsigned consultations"; nurses help doctors close their drafts. |
| P10-20 | **The appointment page** shows a **Consultation** line for people with `encounters.read`: **Open consultation** when `GET /encounters?appointmentId=` finds one (not logged), or **Start consultation** (P10-5) when it is checked in and the person has `encounters.intake`. The day view shows **Start consultation** on checked-in rows without asking per row whether one exists: the start page decides (P10-5). | One request per opened appointment; never one per row. |
| P10-21 | **Privacy rules for clinical text:** never in the address, a page title, a toast, a log, an error report or browser storage; toasts say "Consultation signed.", never content. Clinical text is never put in the query cache of a list. The inactivity sign-out (Phase 3, not built yet) must flush or discard pending saves before signing out; until it exists, a shared computer relies on the server draft. | plan.md §11 Privacy; the guide: "the server-side draft is the copy". |
| P10-22 | **Not built here:** the ICD-10 code search (backend 5.5, P10-64; prescriptions are planned as 10.13 to 10.17), printing a consultation note (Q40), attachments and dangerous-drug prescriptions (not planned by the backend), a reminder for drafts left unsigned and backdated consultations (backend TODO-LATER L-33, L-34), a consultation without an appointment (Q38), the queue (Phase 11). | Not in the API, or a later phase. |
| P10-23 | **A "Past consultations" section on the consultation page**, below **Allergies**, for every status of the open record. It reads nothing until **Show past consultations** is pressed (P10-2), then lists the patient's consultations with `GET /patients/:patientId/encounters`, newest first, **5 a page**, voided ones left out. Each entry: date and time in its branch's zone, branch, practitioner, status, chief complaint, diagnoses (primary first), amendment count. The open record is in the API's list: it shows as one line, **This consultation**, with nothing to open, so the page counts stay true. When it is the only one: "No past consultations". **Hide** closes the section without forgetting what was read, so showing it again reads nothing. | A doctor needs earlier visits while writing today's. Five keeps today's note close. |
| P10-24 | **A past record is read in place:** **View** on an entry opens it under the entry (one open at a time), read-only: chief complaint, vital signs, the four notes, diagnoses, amendments, signature, in its own branch's zone. It is `GET /encounters/:id`, **logged**, made only when **View** is pressed; **Hide record** drops it, and viewing it again reads and logs again (P10-2). No link leaves the page, nothing in it can be edited, signed or amended, and it never touches the open record's autosave or write queue (Q41). | The note stays on the page, with no dialog trapping the focus; leaving would hide what is being written. |
| P10-25 | **Privacy and accessibility of the past record:** nothing of it is kept after it is hidden (`gcTime: 0`), copied into the open note, or put in the address or title. Its headings sit one level below the section's and name the visit ("Plan, 3 Nov 2026"), so no two regions on the page share a name. Focus moves to the opened record's heading, and back to **View** on **Hide record**. | One page now holds two records: they must not be confused. |
| P10-26 | **`/consultations` is headed "Consultations"** (tab title too), with tabs **Unsigned** (default), **Signed** and **Voided**, kept in the address (`?status=finalized` or `voided`). It replaces P10-19's single list of drafts. | Signed consultations can otherwise be found only through a patient or an appointment. |
| P10-27 | **Practitioner:** the picker gains **All practitioners** (`GET /encounters?status=` alone, which the API accepts). It starts on the person's own when they are a practitioner, else on **All practitioners**; the choice stays in the address (`?practitioner=<id>` or `all`) and across tabs (Q42). Without `directory.read` there is no picker: a practitioner sees their own, anyone else all. | Nurses and covering doctors look across practitioners. |
| P10-28 | **Pages:** every tab asks for 20 at a time with the pagination bar (`?page=`, back to 1 when the tab or practitioner changes), newest started first as the API sends them. Replaces the one page of 100. | Signed consultations only grow. |
| P10-29 | Rows stay **patient, patient number, started, practitioner**; each opens the consultation. No clinical text, not logged; opening one is. No search by patient or date (the API has neither: D-37). | The list endpoint carries no more. |
| P10-30 | **Where the clinical summary belongs:** in this plan, as 10.8 to 10.12, because it is a medical record behind `encounters.*` (the same permissions, logged reads and "never on a screen without a clinical role" as consultations) and it replaces part of P10-7. Its code is a feature of its own, `src/features/clinical-summary/`, because the patient page uses it as much as the consultation page. Prescriptions, reserved as 10.8 onward, move to **10.13 onward**. `plans/06-patients.md` only records that the allergy field left the patient form and page. | The guide ([docs/clinical-summary-integration.md](../docs/clinical-summary-integration.md)) is written for "the patient and consultation screens", and its permissions are the consultation ones. |
| P10-31 | _Built (10.8)._ **Allergies leave the patient:** the patient type, form values, fields, length limits and specs lose `allergies`; no request body ever carries it (the API refuses it even blank). The patient page's **Allergies** section and the consultation page's are replaced (P10-32). It shipped on its own, before the summary (Q49). | Backend 5.4a removed the field: the screens now say "None recorded" for every patient, and editing a patient with the field fails with `400`. |
| P10-32 | _Built (10.8)._ **Until the summary is shown (10.10),** for people with `encounters.read`, the **Allergies** section says: "Allergies are now kept in the patient's clinical summary, which this app does not show yet. Ask the patient before treating." It reads nothing and never says "None recorded". People without `encounters.read` (reception, owners, clinic admins) get no allergy section; the patient page shows the line of Q47 instead. | Honest about the gap; a wrong "None recorded" is a safety risk. |
| P10-33 | _Built (10.8)._ **The three error codes of backend 5.5** (`NOT_PROFILE_OWNER`, `SIGNATURE_MISSING`, `PRESCRIBER_DETAILS_MISSING`) join `src/api/errors.ts` and `error-messages.ts` with their own messages, because the synced contract lists them and the type check requires every code. No prescription screen is built. | `npm run api:sync` (82 to 105 operations, 2026-12-16) made `typecheck` and `build` fail until then. |
| P10-34 | _Built (10.9)._ **Every summary read is deliberate,** as P10-2: `useClinicalSummary({ patientId, includeEnteredInError })` is keyed by clinic, patient and that flag; `staleTime: Infinity`, `gcTime: 0`, `retry: false`, no refetch on focus or reconnect, never prefetched. **After every write the summary is read again** (one logged read the write caused), because the API computes the order and the allergy state; the write's answer is not put in the cache. | The guide, part A and C ("re-read the summary rather than inserting the entry yourself"). |
| P10-35 | _Built (10.9)._ **Partial dates** (`onset`, `startedOn`, `occurredOn`, `resolvedOn`, `stoppedOn`): `YYYY`, `YYYY-MM` or `YYYY-MM-DD`, from 1900, not after today in the clinic's zone. Entered with a **Year** field and optional **Month** and **Day** (a day needs a month), sent zero padded with only what was entered, shown as entered ("2018", "Mar 2018", "Mar 5, 2018"), never turned into a date and time. Plain code in `src/lib/datetime/partial-date.ts`; the field is a design-system component (`PartialDateField`, with spec and story). | The guide, part C ("patients often remember only a year"). |
| P10-36 | _Built (10.9)._ **A moved allergy** is recognised only by its exact `notes`, "Moved from the patient record; not yet reviewed by a clinician" (one constant, one function). | The guide, part 0. |
| P10-37 | _Built (10.10)._ **Where it is read:** on the patient page, a **Clinical summary** section below the patient summary, in place of the old Allergies box, for `encounters.read` only (Q43: read when the page opens). On the consultation page, the same section at the top, in place of **Allergies** (Q45), read when the page opens. People without `encounters.read` never see it and nothing is asked. | The guide, part A ("put allergies first"). |
| P10-38 | _Built (10.10)._ **Allergies first, in three states shown differently** (Q44): `not_assessed`, "Allergies not yet asked", with "Ask the patient and record what they say."; `no_known_allergies`, "No known allergies (confirmed {date})", the date of `noKnownAllergiesAt` in the clinic's zone; `has_allergies`, the list in the API's order. A **severe** allergy carries an icon and the word "Severe" on a danger background, never colour alone. A moved allergy carries a **Needs review** pill and "Moved from the old allergies field. Check it with the patient, then mark it entered in error and record it properly." | The guide, part B: "an empty allergy list does not mean no allergies". |
| P10-39 | _Built (10.10)._ **Conditions, medications and history** follow, each in the API's order (never re-sorted, never paged): what, the details the entry has, its partial dates, its status ("Active", "Resolved {date}", "Current", "Stopped {date}") and "Recorded by {name}, {date}". Empty: "No conditions recorded", "No medications recorded", "No history recorded". Status changes show their `statusReason`. | The guide, part A. |
| P10-40 | _Built (10.10)._ **A failed read** shows "The clinical summary could not be loaded." with the request id and **Try again**, and no section of it, never an empty summary. It is not retried by itself (a `500` may mean the read could not be logged). | The guide, part A. |
| P10-41 | _Built (10.11)._ **Recording:** **Add allergy**, **Add medication**, **Add history** (`encounters.intake`) and **Add condition** (`encounters.document`), each a dialog with the guide's fields and limits (part C), checked before sending; **Relative** only for family history; **ICD-10 code** on a condition checked for format only, as for diagnoses (the code search is not in this plan). One `Idempotency-Key` per open dialog (`createIdempotentAction`), so a double press records one entry. The opened clinic is sent. A confirmation toast names the section, never the text ("Allergy recorded."). | The guide, part C. |
| P10-42 | _Built (10.11)._ **No known allergies** (`encounters.intake`): offered in the `not_assessed` state, and as **Confirm again** in `no_known_allergies` (a fresh confirmation); never while an allergy is active. It asks first (Q48): "Confirm that {patient} has no known allergies?". `409 CONFLICT` reads the summary again and says an allergy is on the list. | The guide, part B. |
| P10-43 | _Built (10.12)._ **Status changes** (`encounters.document`), each a button on the entry and a dialog sending the entry's `version`: allergy **No longer applies** (reason required, at most 500), condition **Resolved** (optional resolved date), medication **Stopped** (optional stopped date), any entry **Entered in error** (reason required: "Why is this entered in error?"). Dates not before the start, compared at the coarser precision, checked before sending. Hidden for entries entered in error, and for nurses. Taking the last active allergy off the list makes the state "Allergies not yet asked" again, which the screen says. | The guide, part D: entries are never edited or deleted. |
| P10-44 | _Built (10.12)._ **Show entries entered in error** is a checkbox that reads the summary again with `includeEnteredInError=true` (another logged read); those entries are struck through **and** say "Entered in error" with the reason, never style alone. | The guide, parts A and D. |
| P10-45 | _Built (10.9 to 10.12)._ **Errors** (the guide, part E): `VALIDATION_FAILED` on its fields; `NOT_FOUND`, "We could not find this entry." and the summary read again; `CONFLICT_UNIQUE`, "Already on the list: {existing entry}" (found in the summary, letter case ignored); `CONFLICT` and `VERSION_CONFLICT`, the summary read again with "This entry changed meanwhile. Check it, then try again."; `PATIENT_ARCHIVED`, the API's message; `FORBIDDEN`, "You cannot change this part of the clinical summary."; idempotency codes as everywhere; a failed read as P10-40. On an archived patient (patient page) the add and change controls are hidden. | The guide, part E. |
| P10-46 | _Built (10.8 and 10.10)._ **P10-7's allergies are replaced:** they were read from `GET /patients/:patientId` (not logged, needing `patients.read`); they now come from the summary (logged, needing `encounters.read`). So opening a consultation causes two logged reads (the record and the summary), and the consultation page no longer reads the patient record. Summary writes from the consultation page do not go through its write queue: they change the patient, not the consultation's `version`. | Allergies left the patient in backend 5.4a and became clinical data. |
| P10-47 | _Planned (10.13 to 10.17)._ **Where prescriptions belong:** in this plan, because a prescription lives inside a consultation (its `version`, write queue and sign rules apply). The two consultation writes (`PUT`/`DELETE /encounters/:encounterId/prescription`) join `consultations/api/encounters.ts` and the write queue, because they answer with the consultation and move its `version`; the screens are a feature of their own, `src/features/prescriptions/` (editor, print, settings, signature), because the practitioner pages use them too. Order: the guide's P1 (10.13), P3 (10.14), P4 (10.15), P5 (10.16), then P2 (10.17), so each sign refusal can link to the page that fixes it. Until 10.17, a refusal shows P10-33's messages and nothing is signed. | The guide, part G: the frontend decides the order and the split. |
| P10-48 | _Built (10.13)._ **The editor** (Q51): a **Prescription** section on the consultation page after **Diagnoses**, for a draft and `encounters.document`. Without one: "No prescription" and **Write a prescription**. Each medicine is a group ("Medicine 1") with **Generic name** (required, at most 200), **Brand name** (200), **Strength** (50, hint "For example: 500 mg"), **Form** (50, "capsule"), **Quantity** (50, "#21"), **Instructions** (required, at most 500, "For example: One capsule three times a day"), **Duration** (100, "7 days"). **Add medicine** (up to 30, then it says why), **Move up** and **Move down** (buttons, with "medicine 2" for a screen reader; no dragging), **Remove** on each medicine while there are two or more (no confirmation: nothing is sent until saved); **Notes** (at most 1 000, kept as typed, hint "Printed below the medicines, for example a follow-up date"). Limits are checked before sending, never by cutting what is typed. A line says "Medicines are printed in this order. Drug names are not checked against the patient’s allergies." Drug names are free text: no list to search (L-39) and no allergy check (L-45); the clinical summary at the top of the page already shows allergies and current medications. | The guide, part A. |
| P10-49 | _Built (10.13)._ **Saving** (Q52): **Save prescription** (a secondary button: the page's primary action stays **Sign consultation**) sends the whole list in screen order and the notes (`PUT` replaces both); **Remove prescription** asks first and sends `DELETE`. Both go through the consultation's write queue (P10-3, `writes.savePrescription`, `writes.removePrescription`), so they wait for a note save in flight, and the answer replaces the record. **Discard changes** goes back to what is saved (or to "No prescription"). A started prescription counts as a change only once something is typed in it. Unsaved changes register with the page's writes: **Sign** then stops with the existing "Some of what you typed is not saved." (signing never saves a prescription the doctor did not save), and leaving asks first (`LeaveGuard`). Toasts: "Prescription saved.", "Prescription removed.", never a drug name. | The guide: "queue a prescription save behind any other write in flight"; an empty list is refused, so removing is its own action. |
| P10-50 | _Built (10.13)._ **Editor errors:** `VALIDATION_FAILED` details (`items[1].instructions`) are turned into the form's field names (`items.1.instructions`) and labels ("Medicine 2: Instructions"), each message under its field and in the error summary, as the diagnosis dialog does (plain state, no form library); `RECORD_FINALIZED` and `VERSION_CONFLICT` as P10-10 and P10-9 through the queue, with the unsaved medicines kept as text to copy in the page's **Not saved** box (the editor registers like the autosaved fields); `NOT_FOUND` on remove reads the record again; anything else, `403` included, the shared save failure (`SaveFailure`). | The guide, part F. |
| P10-51 | _Built (10.13)._ **Read-only prescription** (everyone with `encounters.read`, and the doctor once signed): the medicines in order, the generic name first and the brand below it in parentheses, then strength, form, quantity, instructions, duration; the notes. A draft's says "Draft prescription: not issued until the consultation is signed."; a signed one shows its `prescriptionNumber` and "Issued {date and time}" in the branch's zone. Nothing is shown when there is none and the person cannot write one. The past record (P10-24) shows it too. | The guide, part A: `prescriptionNumber` and `issuedAt` are `null` until signing. |
| P10-52 | _Built (10.14)._ **Print prescription** (secondary) in the section, for `encounters.read`, when there is a saved prescription and the consultation is not voided (with unsaved changes the button says "Save the prescription first. The printout shows what is saved.", because the draft preview is the saved prescription; the past record shows none). It opens `/consultations/$encounterId/prescription` (ids only; tab title "Prescription"), which makes the one logged read when it opens, because the press asked for it: never prefetched, `gcTime: 0`, `retry: false`, no refetch. The page shows the sheet, **Print** (primary, the browser's print dialog) and **Back to the consultation**. `404`: "There is no prescription to print."; `409 CONFLICT`: "This consultation was voided, so its prescription cannot be printed."; `500`: the error with request id and **Try again**. The answer lives in that page's state only. | The guide, part C: "Every call is logged … fetch it when the user asks to print." |
| P10-53 | _Built (10.14)._ **The sheet** (`SheetPage`, shown by `PrescriptionPages`/`PrescriptionSheet`, one component for printing and the specimen) follows the guide's layout table: header (clinic, branch, address, phone, email, doctor, specialization, header lines, hours), number, patient (name, age, sex, address, date), the Rx sign (an inline SVG, not a font glyph), medicines, notes, footer (footer note, signature area, doctor, PRC, PTR). A `null` line is left out. `patient.date` is a calendar date shown as given, never converted. Signature area: `embedded`, the image (`data:` URL, which the CSP allows) at most `widthPx` by `heightPx`; `wet`, a line to sign on; `none`, nothing. A draft says "DRAFT – not a valid prescription" at the top, across the sheet and in the footer, a specimen "SPECIMEN – not a valid prescription"; neither shows a number. | The guide, "Laying out the page". |
| P10-54 | _Built (10.14)._ **How it prints** (Q50): the browser's print dialog with a static print stylesheet: `@media print` hides the app shell and everything but the sheet; the paper size comes from CSS named pages (one per `paperSize`: `half_letter` 5.5 × 8.5 in, `a5`, `letter`, `a4`), applied to the whole document with `html:has(...)`; the sheet is a page box of the paper's size and its text uses print sizes in points (10.14a). It is one page whenever it fits, and more complete pages when not. No PDF library, no generated file. The page also says which paper to use and how many pages it prints on ("Prints on 1 page of half letter paper (5.5 × 8.5 in)."), in case a browser ignores the size. | No file with patient data left in Downloads; no large library in the chunk; no runtime styles (CSP). |
| P10-55 | _Built (10.15)._ **Prescription settings** (Q54): a page `/practitioners/$profileId/prescriptions`, "Prescription settings", linked from the practitioner page (and so from **My schedule**) for the doctor themselves (their `practitionerProfileId`, with `encounters.sign`) or with `practitioners.manage`. Anyone else gets no link, and the address shows "no access" without asking. Form: **Header lines** (0 to 3, each 1 to 120, **Add line**, **Remove**), **Footer note** (300), **Print the doctor's hours at the branch**, **Signature** (radio: "Place the stored signature" or "Leave a line to sign by hand"), **Paper size** (Half letter (5.5 × 8.5 in), A5, Letter, A4). Save sends the whole template with the `version` read (`0` creates it); a save that changes nothing is not sent; `409 VERSION_CONFLICT` reads it again and says "Someone else saved these settings first." with the typed values kept. Toast "Prescription settings saved." The template is not a medical record: ordinary query rules, keyed by clinic and profile. | The guide, part D. |
| P10-56 | _Built (10.15)._ **Warning:** while "Place the stored signature" is saved and `hasActiveSignature` is false, the page says "Prescriptions cannot be signed until a signature is stored or the hand line is chosen." (shown to the doctor and to anyone who manages practitioners; for the doctor themselves it links to **My signature**). | The guide: warn in the settings. |
| P10-57 | _Built (10.15)._ **The specimen** below the form: the sheet (P10-53) from `…/prescription-template/preview?branchId=`, with a **Branch** select of the doctor's branches (the ones their schedule names; with no schedule, every active branch), starting on the first. It is read when the page opens, after each save and when the branch changes (not logged; it can carry the signature image, so it is dropped the moment nothing shows it), and says "The specimen shows the saved settings." | The guide: it reads the saved template, not unsaved form values. |
| P10-58 | _Built (10.15)._ **The branch's phone:** the branch form gains **Contact phone** (optional, E.164, checked with the clinic profile's `contact-phone.ts`, which moves to `src/features/clinic/contact-phone.ts` now it has a second user), hint "Printed on this branch's prescriptions instead of the clinic's phone."; blank sends `null` on edit. The branch page shows it. `branches.manage`, as the form already needs. | The guide: "No branch form edits the branch's `contactPhone`." |
| P10-59 | _Built (10.16)._ **My signature** (Q53): a section of the prescription settings page shown only to the doctor themselves with `encounters.sign`. Read when the page opens (`gcTime: 0`, no refetch, never prefetched): the image with "Stored {date}", or "No signature stored". **Store a signature** or **Replace signature** opens a dialog: **Draw** (a canvas for finger, pen or mouse, with **Clear**) or **Upload a picture** (PNG or JPEG, turned into a PNG in the browser and scaled into 100 to 2 000 by 30 to 1 000 px and under 200 KB, shown before saving). Drawing needs a dragging motion, so the upload is the alternative a keyboard or single-pointer user has (WCAG 2.5.7). Then **Current password** and **Save signature**. The image and the password live only in the dialog's state, cleared when it closes. Toast "Signature stored." | The guide, part E: "the most sensitive image in the system". |
| P10-60 | _Built (10.16)._ **Signature errors and removal:** `PASSWORD_INCORRECT` under the password (emptied); `imageBase64` problems (`INVALID_FORMAT`, `TOO_LONG`, `OUT_OF_RANGE`) under the picture; `429 RATE_LIMITED` "Too many attempts. Try again in {n} minutes." from `Retry-After`; `NOT_A_PRACTITIONER` its message; `CONFLICT` "Send it again.". **Remove signature** asks first and sends `DELETE`: for the doctor themselves, and for `practitioners.manage` on the same page when the template's `hasActiveSignature` is true (the image is never read for them); `404` reads again. Toast "Signature removed." | The guide, parts E and F. |
| P10-61 | **Sign refusals** (the sign button, P10-15): `422 PRESCRIBER_DETAILS_MISSING`, "This prescription needs the PRC licence number on the practitioner profile. Nothing was signed.", with **Edit practitioner profile** for `practitioners.manage`, otherwise "Ask a clinic admin to add it."; `422 SIGNATURE_MISSING`, "Store a signature, or choose to sign by hand in the prescription settings. Nothing was signed.", with **Prescription settings**. The draft and its `version` are unchanged, so the doctor signs again after the fix. | The guide, part B: on either `422` nothing was signed. |
| P10-62 | **Warn before Sign** (Q55): on a draft with a saved prescription, for its own practitioner, the page reads the doctor's template (`embedSignature`, `hasActiveSignature`) and practitioner profile (`prcLicenseNumber`), neither logged, and shows P10-61's text and link above **Sign consultation** when one would refuse. The button stays usable: the server decides. | Avoids a failed sign; the guide suggests it. |
| P10-63 | _Planned (10.13 to 10.17)._ **Privacy:** the print answer and the signature image never go in browser storage, a long-lived cache, the address, a title, a toast or a log; leaving the print page or closing the signature dialog drops them. The prescription inside the consultation follows P10-2 and P10-21. | The guide: "Do not keep the answer … `Cache-Control: no-store`"; "Never keep the image". |
| P10-64 | _Planned._ **Not built in 10.13 to 10.17:** dangerous-drug (S2) prescriptions and the yellow form (L-36), a drug list (L-39), drug–allergy and drug–drug warnings (L-45), adding the medicines to the patient's medications in one step (L-43), the ICD-10 code search for diagnoses (backend 5.5, not planned), printing the consultation note (Q40). Whether the printed sheet meets a pharmacy's rules is still Q15b (plan.md §15.2): the sheet prints what the API gives and makes no legal claim. | Not in the API, or not asked for. |

## 3. Start condition

- Phases 6, 7 and 9.0 to 9.5 are built (they are; Phase 9's end-to-end items are not written yet).
- `docs/openapi.json` has the 13 encounter operations (82 in all; copied from the backend). 10.0 regenerated `src/api/schema.d.ts` from it (`api:check` passes).
- Test data (backend `npm run db:seed:dev`, **run on the day of the test**): at Sunrise's Main branch, a nurse's **draft** for today's walk-in Lourdes Navarro (chief complaint, one set of vital signs) and a **signed** consultation for today's Angela Reyes (SOAP notes, two diagnoses, the primary coded `J06.9`, one amendment), which completed her appointment. Accounts: `doctor@sunrise.test` (writes, signs, amends), `nurse@sunrise.test` (intake only), `reception@sunrise.test` and `owner@sunrise.test` (no medical records).
- For prescriptions (10.13 to 10.17, the guide's "Seeded data"): Angela Reyes's signed consultation carries a two-item prescription issued as `RX-000001` (prints with `signatureLine: embedded`); the doctor has started a one-item prescription on Lourdes Navarro's draft (prints as a draft); `doctor@sunrise.test` has PRC and PTR numbers, a template (one header line, a footer note, hours shown) and a stored sample signature.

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
| Patient form and page (10.8 and 10.10 built) | Allergies field and box | No allergy field; the box becomes the **Clinical summary** section for `encounters.read` (P10-31, P10-37) |
| Consultation page (10.8 and 10.10 built) | Allergies read from the patient record | The clinical summary at the top (P10-46) |
| `src/api/errors.ts`, `error-messages.ts` (10.8, built) | No 5.5 codes | `NOT_PROFILE_OWNER`, `SIGNATURE_MISSING`, `PRESCRIBER_DETAILS_MISSING` (P10-33) |
| Consultation page (10.13, built) | Ignores `prescription` in the record | A **Prescription** section after Diagnoses (P10-48 to P10-51); `use-consultation-writes.ts` gains `savePrescription` and `removePrescription` (P10-49) |
| Past record (10.13, built) | No prescription | Shows it read-only (P10-51) |
| Practitioner page (10.15, built) | Schedule and details | **Prescription settings** link for the doctor themselves or `practitioners.manage` (P10-55) |
| Branch form and page (10.15, built) | No phone | **Contact phone**; `contact-phone.ts` moves from `clinic/profile/` to `clinic/` (P10-58) |
| Sign button (10.17, built) | P10-33's messages for the two prescription refusals | Each refusal links to its fix; a warning before signing (P10-61, P10-62) |
| Global stylesheet and `PrintPage` (10.14, built) | Named pages for A4 and half letter only | Named pages for A5 and letter too, all with margin 0; `PrintPage` is a page box of the paper's size (P10-54, 10.14a) |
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

### 10.8 Allergies leave the patient (M9, built)

Small enough to ship alone. The patient form has no **Allergies** field. The patient page and the consultation page have an **Allergies** section with P10-32's text for `encounters.read`, none for anyone else. The consultation page stops reading `GET /patients/:patientId`. The e2e specs that look for the old box change with it.

### 10.9 to 10.12 The clinical summary (M10 to M13, built)

One component, **Clinical summary**, used on both pages: **Allergies** (the state, then the list), **Conditions**, **Medications**, **History** (each a sub-section with its add button for those who may add), then **Show entries entered in error**. Dialogs: **Add allergy**, **Add condition**, **Add medication**, **Add history**, **No longer applies**, **Resolved**, **Stopped**, **Entered in error**, and the **No known allergies** confirmation. On a phone (Q46) the allergies stay open and the other three sit behind **Show conditions, medications and history ({n})**.

### 10.13 Writing the prescription (M15, built)

On `/consultations/$encounterId`, after **Diagnoses**: the **Prescription** section (P10-48 to P10-51): **Write a prescription**, the medicine groups, **Add medicine**, **Notes**, **Save prescription** (the section's own button; the page's primary action stays **Sign consultation**), **Remove prescription**; read-only text for everyone else and after signing.

### 10.14 Printing (M16, built)

`/consultations/$encounterId/prescription` (P10-52 to P10-54): heading **Prescription**, the paper line, **Print**, **Back to the consultation**, the sheet. On paper only the sheet prints.

### 10.15 Prescription settings (M17, built)

`/practitioners/$profileId/prescriptions` (P10-55 to P10-57): heading **Prescription settings** with the doctor's name, the form, the warning, **Save settings**, then **Specimen** with **Branch** and the sheet. The branch form's **Contact phone** (P10-58).

### 10.16 The doctor's signature (M18, built)

On the same page, **My signature** for the doctor themselves (P10-59, P10-60): the stored image, **Store a signature** or **Replace signature**, **Remove signature**; the dialog with **Draw** and **Upload a picture**, **Current password**, **Save signature**. For `practitioners.manage`: **Remove signature** only, when one is stored.

### 10.17 Signing with a prescription (M19, built)

The sign button's refusals and the warning above it (P10-61, P10-62).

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
src/features/clinical-summary/   (10.9 to 10.12, built)
  api/          clinical-summary.ts (useClinicalSummary: deliberate reads, P10-34; useRecordEntry,
                useConfirmNoKnownAllergies, useChangeEntryStatus, each followed by one read)
  moved-allergy.ts          the "needs review" detector (+ spec)
  summary-errors.ts         the error mapping of P10-45 (+ spec)
  ClinicalSummary.tsx       the section: allergy state, the four lists, entered in error
  sections/     AllergySection, ConditionSection, MedicationSection, HistorySection, EntryParts
                (the parts every entry shares)
  record/       EntryDialog (one add dialog, driven by use-entry-forms.ts: the four sections'
                fields, limits and messages), NoKnownAllergies
  status/       StatusChangeDialog (no longer applies, resolved, stopped, entered in error)
src/features/prescriptions/   (10.13 to 10.17 built)
  api/          print.ts (usePrescriptionPrint: deliberate, P10-52; built), template.ts (template, save,
                specimen; built), signature.ts (read, store, remove: never kept, P10-63; built)
  editor/       PrescriptionSection (editor or text), PrescriptionEditor (the medicine groups, notes,
                save, discard, remove), PrescriptionView (read-only, also in the past record),
                prescription-form-values.ts (rows, limits, body, API fields to form fields, + spec) (built)
  print/        PrescriptionPrintPage, PrescriptionSheet (print and specimen; the Rx sign is drawn
                inside it) (built)
  settings/     PrescriptionSettingsPage (the form is inside it), PrescriptionSpecimen,
                template-form-values.ts (+ spec), settings-access.ts (who may open it) (built)
  signature/    MySignature (also RemoveSignature, for managers), SignatureDialog, SignaturePad,
                signature-image.ts (scale into the limits, the PNG from a picture, + spec) (built)
  SigningReadiness.tsx       the warning before Sign, and the refusal text (10.17)
src/features/consultations/api/encounters.ts  gains useSavePrescription, useRemovePrescription (10.13, built)
src/lib/datetime/partial-date.ts                parse, check and show partial dates (+ spec)
src/design-system/components/date-fields.tsx   adds PartialDateField (+ spec, story)
src/routes/_app/_clinic/consultations.tsx       the encounters.read gate
src/routes/_app/_clinic/consultations/  index.tsx, new.tsx, $encounterId.tsx
                                        $encounterId_.prescription.tsx (10.14, built)
src/routes/_app/_clinic/practitioners/$profileId_.prescriptions.tsx   (10.15, built)
tests/e2e/consultations.spec.ts            reads the seeded records; refusals; cross-clinic
tests/e2e/consultation-writing.spec.ts     every change, in a clinic the spec creates
tests/e2e/prescriptions.spec.ts            (M20, built) Sunrise refusals; writing, settings and signing in a created clinic
```

## 7. Backend endpoints

All available (backend 5.4, 5.4a and 5.5):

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
| `GET /patients/:patientId` (allergies, not logged) | `patients.read` | 10.1; **no longer used here since 10.8** |
| `GET /patients/:patientId/clinical-summary?includeEnteredInError=` (**logged**) | `encounters.read` | 10.10, 10.12 |
| `POST /patients/:patientId/allergies`, `…/medications`, `…/history-entries` (`Idempotency-Key`), `POST …/allergies/no-known` | `encounters.intake` | 10.11 |
| `POST /patients/:patientId/conditions` (`Idempotency-Key`) | `encounters.document` | 10.11 |
| `POST …/allergies/:entryId/inactivate`, `…/conditions/:entryId/resolve`, `…/medications/:entryId/stop`, `…/{allergies,conditions,medications,history-entries}/:entryId/entered-in-error` | `encounters.document` | 10.12 |
| `PUT`/`DELETE /encounters/:encounterId/prescription` (through the write queue) | `encounters.document` | 10.13 (built) |
| `GET /encounters/:encounterId/prescription/print` (**logged**) | `encounters.read` | 10.14 (built) |
| `GET`/`PUT /practitioners/:profileId/prescription-template`, `GET …/preview?branchId=` (not logged) | own profile with `encounters.sign`, or `practitioners.manage` | 10.15, 10.17 (built) |
| `POST`/`PATCH /branches` (`contactPhone`) | `branches.manage` | 10.15 (built) |
| `GET`/`PUT /practitioners/:profileId/signature` | own profile with `encounters.sign` only | 10.16 (built) |
| `DELETE /practitioners/:profileId/signature` | own profile, or `practitioners.manage` | 10.16 (built) |
| `GET /practitioners/:profileId` (`prcLicenseNumber`, not logged) | `directory.read` | 10.17 (built) |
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

### M9: Allergies leave the patient (10.8)

Tests first:
- `patient-form-values.spec.ts`, `RegisterPatientPage.spec.tsx`, `EditPatientPage.spec.tsx`: no **Allergies** field; the body sent never contains `allergies`, not even blank; the fixtures lose it.
- `PatientPage.spec.tsx`: with `encounters.read`, the **Allergies** section says P10-32's text, never "None recorded"; without it, no allergy section and Q47's line; the patient answer has no `allergies`.
- `ConsultationPage.spec.tsx` (and `src/test/consultation-page.tsx`): the section says P10-32's text; no request for `GET /patients/:patientId` (an unexpected request fails the spec).
- `errors.spec.ts`, `error-messages.spec.ts`: the three 5.5 codes have their own messages.
- e2e: `patients.spec.ts` (the receptionist sees no **Allergies** box) and `consultations.spec.ts` (the same for the receptionist and owner; the nurse sees the new text).

Acceptance: `typecheck`, `api:check`, lint, format check, `build`, both Vitest runs and the two e2e specs pass; no file reads `allergies` from a patient.

### M10: Foundations (10.9)

- `clinical-summary.spec.tsx` (hooks): keyed by clinic, patient and the flag; one read on mount, none on focus or a second screen, not retried, not kept; the flag sends `includeEnteredInError=true`; a clinic switch never shows the other clinic's summary; each create sends its body, the opened clinic and a key, and is followed by exactly one read; status changes send `version`.
- `partial-date.spec.ts` (both time zone runs): `2018`, `2018-03`, `2018-03-05` accepted and zero padded; a day without a month, `2023-02-30`, `1899`, tomorrow in Manila (today in New York) refused; shown as "2018", "Mar 2018", "Mar 5, 2018"; "not before" at the coarser precision (`2020` is not before `2020-05`).
- `PartialDateField` spec (axe) and story: three labelled parts, errors linked.
- `moved-allergy.spec.ts`: only the exact text; `summary-errors.spec.ts`: every code of P10-45.

### M11: Reading (10.10)

- `ClinicalSummary.spec.tsx`: each allergy state as P10-38 (and the empty list in `not_assessed` never reads as "none"); the API's order kept; a severe allergy with icon and word; a moved allergy marked; conditions, medications and history with partial dates and statuses; a `500` shows P10-40 with **Try again**, no empty section, no retry by itself; nothing rendered or asked without `encounters.read`; axe for each state; 360 px.
- `PatientPage.spec.tsx`: the section where Q43 puts it, one logged read on opening; on an archived patient no add or change control.
- `ConsultationPage.spec.tsx`: the summary at the top; opening causes exactly two logged reads (record, summary), none on focus.

### M12: Recording (10.11)

- One spec per dialog: required fields, the guide's limits at and past each one, **Relative** only for family, partial dates, a double press records one entry, a retry reuses the key, field errors from the API under their fields, `CONFLICT_UNIQUE` names the existing entry, `PATIENT_ARCHIVED` shows its message, one read of the summary after a save.
- Permissions: a nurse adds an allergy, a medication and history, never a condition; reception sees no button.
- `NoKnownAllergies.spec.tsx`: offered in `not_assessed`, **Confirm again** in `no_known_allergies`, never with an active allergy; asks first; `409` reads again and explains.

### M13: Status changes (10.12)

- `StatusChangeDialog.spec.tsx`: each action's body with `version`; reasons required and at most 500; resolved and stopped dates not before the start (coarser precision) and the API's `OUT_OF_RANGE` under the field; `VERSION_CONFLICT` and `CONFLICT` read again with P10-45's text; no action on an entry entered in error; none for a nurse; the last active allergy taken off the list shows "Allergies not yet asked".
- **Show entries entered in error**: reads again with the flag (one logged read), struck through with the word and the reason.

### M14: End-to-end (real API, after M9 to M13, planned)

Chromium, with the two consultation files' setup (README) and today's seed.
1. Read-only, Sunrise (the guide's "Seeded data"): as `doctor@sunrise.test` and `nurse@sunrise.test`, Pedro Bautista Jr.'s conditions, medications, sulfonamide allergy and history in the API's order; Maria Santos's penicillin allergy (severe, or on a database seeded before 5.4a the moved one marked **Needs review**); Angela Reyes "No known allergies (confirmed …)"; Maria Theresa Santos "Allergies not yet asked"; Lourdes Navarro's medication entered in error appears only with **Show entries entered in error**. The summary at the top of a seeded consultation. Reception and owner: no section, no allergy box, the API answers `403`. Lakeside (`multi@doctayo.test`): a Sunrise patient's summary is not found.
2. Writing, in a clinic the spec creates (as `consultation-writing.spec.ts`): the nurse confirms **No known allergies**, then records an allergy (the state becomes the list), a medication and history; a duplicate allergy is refused as already on the list; the doctor adds a condition, resolves it, stops the medication, takes the allergy off the list (the state goes back to "not yet asked") and marks the history entry entered in error, then shows it; an archived patient's summary has no controls.
3. Logged reads counted on the network: one per page opening and per write; none on focus. axe at 1280 and 360 px.

**Acceptance (10.8 to 10.12):** §9's checks; no screen reads or sends `patient.allergies`; no summary read the person did not cause; no "None recorded" or empty summary standing in for an unknown or failed one.

### M15: Writing the prescription (10.13, built)

- `encounters.spec.tsx`: the save body and the remove call, with the opened clinic; each answer replaces the record without another read.
- `prescription-form-values.spec.ts`: rows to the body; each limit at and past it (200, 50, 500, 100, 1 000); the limits are the API's (30 medicines); a started but empty prescription is no change; `items[1].instructions` to `items.1.instructions` and "Medicine 2: Instructions".
- `PrescriptionSection.spec.tsx` (axe in each state): write, add, move up and down (the order sent), remove a medicine (not the last), remove the prescription (asks first); required fields; the 30 limit says why; unsaved changes stop **Sign** and make leaving ask; `VALIDATION_FAILED` under the right medicine's field; `RECORD_FINALIZED` read-only with the typed medicines kept; a nurse sees text only, reception sees nothing (no request either way); a signed one shows its number and issue time in the branch's zone (both time zone runs); toasts without drug names; a prescription save waits behind a note save in flight.
- `PastRecord.spec.tsx`: a past consultation's prescription, read-only.

### M16: Printing (10.14, built)

- `PrescriptionPrintPage.spec.tsx`: exactly one logged read when it opens, none on focus, no retry; `404`, `409` and `500` states; **Print** opens the print dialog (spied); tab title "Prescription"; leaving drops the answer (nothing in the query cache after unmount).
- `PrescriptionSheet.spec.tsx` (axe): every field of the layout table; generic name above the brand; `null` lines left out; `embedded` shows the image with its size limits, `wet` a line, `none` nothing; a draft and a specimen marked and without a number; the date shown as given in both time zone runs.
- `PrescriptionSection.spec.tsx`: **Print prescription** for a nurse and on a signed consultation, none when voided or before the first save, and the ask-to-save line for unsaved changes.
- `print-page.spec.tsx`: A5 and letter paper.
- `routes.spec.tsx`: "no access" without `encounters.read`, asking for nothing; the print view reads only the print answer, not the consultation.

### M17: Prescription settings (10.15, built)

- `PrescriptionSettingsPage.spec.tsx` (axe): the doctor themselves and `practitioners.manage` see it, another doctor and a nurse get "no access" with no request; the defaults (`version` 0) and the first save creating it; the body; 0 to 3 header lines, 1 to 120 characters each, footer 300; a save with no change is not sent; `VERSION_CONFLICT` reads again and keeps what was typed; the warning of P10-56; the specimen read after each save and when the branch changes, marked SPECIMEN.
- `PractitionerPage.spec.tsx`: the link only for those who may use it.
- `BranchPage.spec.tsx` / `NewBranchPage.spec.tsx`: **Contact phone** sent as E.164, refused when not, blank sends `null` on edit; `contact-phone.spec.ts` moves with its file.

### M18: The doctor's signature (10.16, built)

- `signature-image.spec.ts`: scaling into 100–2 000 by 30–1 000 px keeping the shape, too small refused, the 200 KB limit (plain code: jsdom has no canvas, so drawing and the PNG conversion are checked in M20).
- `MySignature.spec.tsx` (axe): only for the doctor themselves; read when the page opens, nothing kept after leaving; store and replace send the image and the password; `PASSWORD_INCORRECT`, the image errors, `429` with its wait, `NOT_A_PRACTITIONER`, `CONFLICT`; remove asks first; the password and image gone after closing; nothing written to browser storage.
- For `practitioners.manage`: **Remove signature** when `hasActiveSignature`, and no signature request at all.

### M19: Signing with a prescription (10.17, built)

- `SignButton.spec.tsx`: each `422` with its text and link (by permission), the draft and its `version` unchanged, signing again works after the fix.
- `SigningReadiness.spec.tsx`: the warning when the template places a signature and none is stored, or the profile has no PRC number; no reads without a saved prescription or for anyone but the consultation's practitioner; the reads are the unlogged ones only.

### M20: End-to-end (real API, after M15 to M19, built)

Chromium, with the consultation files' setup (README) and today's seed, in `tests/e2e/prescriptions.spec.ts`.
1. Sunrise, read-only: as `nurse@sunrise.test` and `doctor@sunrise.test`, Angela Reyes's `RX-000001` shows read-only and prints with the stored signature (an `<img>` with a `data:` URL, no CSP violation); Lourdes Navarro's draft prints marked "DRAFT – not a valid prescription"; with print media emulated only the sheet is visible. Reception and owner: no section, no print, the API answers `403`. Lakeside (`multi@doctayo.test`): the print address of a Sunrise consultation is not found.
2. A clinic the spec creates (as `consultation-writing.spec.ts`): the doctor writes a two-medicine prescription, reorders it, saves; signing is refused for the missing PRC number, which the owner adds; refused for the missing signature; the doctor uploads a generated PNG (password again), signs, and sees `RX-000001` of that clinic; it prints `embedded`. The doctor saves a header line and the hand line; the specimen shows them; the branch phone set on the branch form appears on the specimen. The owner removes the doctor's signature without seeing it.
3. One logged read per print page opening, none on focus; axe at 1280 and 360 px.

**Acceptance (10.13 to 10.17):** §9's checks; no print read the person did not ask for; a draft or specimen never prints without its mark; the signature image never outlives its screen.

## 9. Acceptance criteria

- Every milestone's specs pass (New York and Manila runs), plus lint, format check, typecheck, `api:check`, `tokens:check`, `i18n:extract` with no missing message, `build`. Each new route chunk stays under 100 kB gzip.
- The M6 e2e passes against the real API on Chromium (Firefox and WebKit in Docker); so do M14 and M20 once built.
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
- **Q40:** Should a signed consultation note be **printable** (for referrals or the patient)? **Not in this phase**; the prescription printing of 10.14 prints the prescription only, not the note (P10-64).

Decided for 10.6 and 10.7 by starting them (the default of each):

- **Q41 (decided 2026-12-01):** How should a past consultation open while writing? **In place, under its entry** (P10-24). Alternative: a side panel, which covers part of the note and blocks typing while open.
- **Q42 (decided 2026-12-01):** May the list show **all practitioners'** consultations (names of patients, no clinical text) to anyone with `encounters.read`? **Yes**; the API already allows it.

Decided for 10.8 to 10.12 (2026-12-16): the product owner accepted the recommendation of each.

- **Q43 (decided 2026-12-16, the recommendation):** On the patient page, is the summary read **when a clinician opens the page** (recommended: allergies are safety information, and the old box showed them at once), or only after **Show clinical summary** (fewer audit rows, as the patient's consultations, P10-18)?
- **Q44 (decided 2026-12-16, the recommendation):** Wording of the three allergy states. Recommended: "Allergies not yet asked" with "Ask the patient and record what they say."; "No known allergies (confirmed {date})"; the list under "Allergies". Alternative: "Allergies not recorded" and "NKA" (shorter, but "not recorded" reads like "none" and "NKA" is jargon).
- **Q45 (decided 2026-12-16, the recommendation):** On the consultation page, the summary sits **at the top, in place of Allergies, in the one column** (recommended: allergies are read before anything else; no layout change). Alternative: a side column beside the note on wide screens (keeps it in view while writing, but the page is built as one reading column and a phone has no room for it).
- **Q46 (decided 2026-12-16, the recommendation):** How much on a phone (and on the consultation page at any width)? Recommended: allergies always open; conditions, medications and history behind **Show conditions, medications and history ({n})**, open by default on the patient page at desktop width. Alternative: everything open everywhere (longer scroll before the note).
- **Q47 (decided 2026-12-16, the recommendation):** Should reception, who no longer see allergies, get a hint? Recommended: one neutral line on the patient page for people without `encounters.read`: "Allergies and other clinical information are visible to doctors and nurses." Alternative: nothing. A real "has allergies" flag for reception would need the backend (D-38).
- **Q48 (decided 2026-12-16, the recommendation):** Does **No known allergies** ask for confirmation? Recommended: yes, naming the patient (it is a clinical statement). Alternative: one press.
- **Q49 (decided 2026-12-16, the recommendation):** Does 10.8 ship alone now (recommended: it stops a wrong "None recorded" today and is small), or wait and land with 10.10 (no interim text, but the broken screens stay until the summary is built)?

Decided for 10.13 to 10.17 (2026-12-17): the product owner accepted the recommendation of each.

- **Q50 (decided 2026-12-17, the recommendation):** How is a prescription printed? Recommended: **the browser's print dialog** with a print stylesheet sized from `paperSize` (P10-54): nothing to download, no library. Alternative: a PDF built in the browser (exact layout everywhere, but a large library over the 100 kB chunk budget, and a file with patient data left on the computer).
- **Q51 (decided 2026-12-17, the recommendation):** Where does the editor sit? Recommended: **in the consultation page, after Diagnoses** (one reading column, as Q45; the allergies at the top stay in reach). Alternative: a tab of its own (less scrolling, but hides the note while prescribing).
- **Q52 (decided 2026-12-17, the recommendation):** When is it saved? Recommended: **an explicit Save prescription** (a list of medicines is replaced whole on each save and every save is audited; half-typed medicines would be refused). Alternative: autosave like the notes.
- **Q53 (decided 2026-12-17, the recommendation):** How is the signature entered? Recommended: **both drawing and uploading a picture** (the upload is the alternative for keyboard and single-pointer users). Alternative: drawing only, or uploading only.
- **Q54 (decided 2026-12-17, the recommendation):** Where do the template and signature live? Recommended: **a "Prescription settings" page per practitioner**, linked from the practitioner page (so from **My schedule** for the doctor), because a template belongs to the practitioner profile of one clinic. Alternative: the account page (not tied to a clinic, while a doctor's profile and template are per clinic).
- **Q55 (decided 2026-12-17, the recommendation):** Warn before **Sign** about a missing signature or PRC number? Recommended: **yes** (two reads that are not logged, only on a draft with a prescription). Alternative: only handle the refusal (P10-61).
- **Q56 (decided 2026-12-17, the recommendation):** May a draft be printed (marked "DRAFT – not a valid prescription")? Recommended: **yes**, as the API allows, so the doctor can check the layout before signing. Alternative: print only signed prescriptions.

Backend request: **D-38** (optional, Q47): a "has allergies" flag a receptionist may read, without the allergies themselves (the guide's "Not available yet").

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

### M6 End-to-end (2026-12-15)

Two Chromium files, **18 specs, all passing against the real API** (`npx playwright test tests/e2e/consultations.spec.ts tests/e2e/consultation-writing.spec.ts --project=chromium --workers=1`, about 2 minutes). Built as the plan's M6 with these differences:

- **`consultations.spec.ts` (6 specs)** reads Sunrise's seeded records and writes nothing, so the nurse's part there is only reading: she opens the newest unsigned draft, sees the notes as text, no **Sign consultation** and no **Void consultation**, and her **Past consultations** read nothing until asked (one history request on the press). Writing as a nurse is in the second file, in the e2e clinic. The receptionist and the owner: no menu item, "no access" for a typed address, no trace on the appointment or patient page, and the API answers them `403` for a record and for a patient's history. The doctor: the signed record (diagnoses, primary, amendment, signature), her appointment **Completed** with **Open consultation**, her patient's list on request. Another clinic: `multi@doctayo.test` in Lakeside gets "We could not find this consultation" (and sees nothing of the patient); **Lakeside's owner** holds no clinical role, so gets "no access", not "not found" (the plan said "not found" for both).
- **`consultation-writing.spec.ts` (12 specs)** runs in a clinic it creates, made through **the API calls the screens make** (`tests/e2e/fixtures/encounter-clinic.ts`: the platform admin creates it, the owner's setup link and two invitations are read from the API's mail files) instead of clicking through those screens, which earlier specs already cover. A member cannot change their own roles (`SELF_ACTION_FORBIDDEN`), so the owner cannot also be the doctor: the clinic has an owner, an **invited doctor** (a practitioner, who signs) and an **invited nurse**, and two patients with a checked-in walk-in each. It covers: starting (a second window's press opens the same consultation), the nurse's intake (limits, a removed set, a reload), notes saved by the pause alone and after a reload, diagnoses (add, a refused code, make primary, edit, remove), "someone else saved first" between two windows (the other window's change shown, the typed plan kept, **Save again**), signing (asked first, read-only, appointment **Completed**), a window left editing finding it signed (the **Not saved** box, turned into an amendment), voiding and starting again, the three lists and **All practitioners** for the nurse, and a new visit's past consultations (one history read on the press, one record read per **View**, a second after **Hide record**, none on hiding and showing the section, today's note untouched). A last sweep loads a draft, a signed, a voided record and the lists at 1280 and 360 px: no sideways scrolling, no axe violation; every window is also checked for Content-Security-Policy violations.
- **No audit-row check:** the contract has no call to read the audit log, so "one audit row per view" is checked as one logged read per press, counted on the network.
- **Limits of the API shape the run:** a full page load restores the session with a refresh the API limits to 30 a minute per address, so `go()` and `reload()` (`fixtures/session.ts`) pace loads; run the two files with `--workers=1` (parallel files share the limit). Invitation acceptance is limited to 5 per 15 minutes per address and one run uses 2, so a third run within 15 minutes needs the API restarted (it keeps the counts in memory). Each run leaves one "E2E Consultations ..." clinic behind.
- **What it found:** nothing wrong in the app. Every failure on the way was in the specs (names matching as substrings, such as the heading "Consultation" in "Start a consultation" and the tab "Signed" in "Unsigned"; a toast read twice by its live region) or the API's limits above. The overflow check at 360 px now waits for the layout after the resize (it once measured 115 px at that moment and passed on every later run; not reproduced).
- **Backend 5.5 was already running:** the API under test is built from the backend's HEAD (`bc4d15e`, with uncommitted changes to its seed and tests), which includes prescriptions, ICD-10 lookup and signatures. The records now carry a `prescription` field and the seed gives today's signed consultation an issued prescription; none of that changes the screens built here.
- **Not run:** Firefox, WebKit and the phone project (the specs skip them), the Docker e2e image, CI.

Verified (2026-12-15): `consultations.spec.ts` and `consultation-writing.spec.ts` pass (18 specs); lint, format check and typecheck pass; the Vitest suite is unchanged (162 files, 2457 specs).

### 10.8 Allergies leave the patient (2026-12-16)

Built as planned (P10-31 to P10-33, §5's 10.8 and the tests of M9; Q47 and Q49 as recommended), with these differences, which the plan body above already describes or which are recorded here:

- **The patient form** has no **Allergies** field, value, label or length limit; registration and editing never send `allergies`. The spec of the 2,000-character limit lost its allergies case (the field is gone).
- **The patient page:** for `encounters.read`, an **Allergies** section first with P10-32's text (no read); for everyone else, in its place, the plain line of Q47 ("Allergies and other clinical information are visible to doctors and nurses."). "None recorded" is gone.
- **The consultation page:** the **Allergies** section with the same text for everyone who may open it (it needed `patients.read` before, as it read the patient record); the page no longer reads `GET /patients/:patientId`, and the specs' helper no longer serves it, so such a read would fail them. The text is written twice (the two pages draw their sections differently); 10.10 replaces both.
- **The three 5.5 codes** have their own messages: `NOT_PROFILE_OWNER` ("Only the practitioner themselves, or someone who manages practitioners, can do this."), `SIGNATURE_MISSING` and `PRESCRIBER_DETAILS_MISSING`, worded with "practitioner" (P7-1). No screen uses them.
- **The e2e specs** changed with it (`patients.spec.ts`: the receptionist sees no **Allergies** box but the line; `consultations.spec.ts`: the same for the receptionist and owner, and the nurse sees the new text) but **were not run**: the running API (Docker) predates 5.4a (no summary route), the read-only spec needs today's seed, and both need the API to allow the preview origin.
- **Files:** `src/api/` (`errors.ts`, `error-messages.ts`, their specs), `features/patients/` (`form/patient-form-values.ts`, `form/use-patient-form.ts`, `form/PatientFields.tsx`, `record/PatientPage.tsx`, their specs), `features/consultations/record/` (`RecordSections.tsx`, `ConsultationPage.tsx`, its spec), `src/test/consultation-page.tsx`, fixtures in `PatientsPage.spec.tsx` and `src/app/routes.spec.tsx`, `tests/e2e/` (`patients.spec.ts`, `consultations.spec.ts`), and the message catalogues.

Verified (2026-12-16): the new and changed specs failed first for the expected reason; 162 Vitest files, 2467 specs pass (New York) and the Manila pass (978 for `src/lib`, `src/test`, `src/api`, appointments, consultations and patients); lint, format check, typecheck, `api:check` (105 operations), `tokens:check` and `build` pass; no file reads `allergies` from a patient. `size` still fails: startup JavaScript 253.5 kB gzip.

Not verified: the two e2e specs (above); anything against an API on 5.4a.

### 10.9 Clinical summary foundations (2026-12-17)

Built as planned (P10-34 to P10-36, the error mapping of P10-45 and the tests of M10), with these differences, which the plan body above already describes or which are recorded here. No screen uses any of it yet (10.10 onward).

- **The hooks** (`features/clinical-summary/api/clinical-summary.ts`): `useClinicalSummary({ patientId, includeEnteredInError, enabled })` reads as P10-34 and takes `enabled`, for a section that is not open or a person without `encounters.read`. The writes are three hooks: `useRecordEntry` (one hook for the four sections, the section chosen in its variables; a key and the opened clinic), `useConfirmNoKnownAllergies` (no body) and `useChangeEntryStatus` (inactivate, resolve, stop, entered in error, each with `version`; an empty resolved or stopped date is left out). Each success marks every summary read of that patient stale, so whatever screen shows it reads it once again; the answer itself is not cached.
- **Partial dates** (`src/lib/datetime/partial-date.ts`): `partialDateOf` turns a typed year, month and day into the value to send or one of five problems (a year not yet four digits, a day without a month, a date that does not exist, before 1900, after today); `today` is passed in, so the clinic's zone decides (the spec runs in both zones). `formatPartialDate` shows "2018", "Mar 2018", "Mar 5, 2018"; `isBeforeStart` compares at the coarser precision.
- **`PartialDateField`** (design system, with spec and three stories): **Year**, then **Month** (by name) and **Day**, in one group with the legend, hint and error linked to every part; `today` is required; the name goes on the year. It says why a date is refused at once, except a year still being typed, which only counts as incomplete (`onIncompleteChange`), as `DateField` does.
- **Errors** (`summary-errors.ts`, `summaryFailure`): as P10-45; `CONFLICT_UNIQUE` also reads the summary again, so the entry already on the list is on screen; `PATIENT_ARCHIVED` has the summary's own text (the catalogue's speaks of booking).
- **The moved-allergy check** (`moved-allergy.ts`) keeps the backend's note private to that file.
- **Files:** `features/clinical-summary/` (`api/clinical-summary.ts`, `moved-allergy.ts`, `summary-errors.ts`, their specs), `src/lib/datetime/partial-date.ts` (+ spec), `src/design-system/components/date-fields.tsx` (+ spec, stories), and the message catalogues.

Verified (2026-12-17): the new specs failed first for the expected reason; 166 Vitest files, 2534 specs pass (New York) and the Manila pass (1030 for `src/lib`, `src/test`, `src/api`, appointments, consultations, patients and the clinical summary); lint, format check, typecheck, `api:check`, `tokens:check`, `build` and `storybook:build` pass; every string is in the catalogue. `size` still fails: startup JavaScript 253.9 kB gzip (253.5 after 10.8).

Not verified: anything against an API on 5.4a (the hooks are covered by mocked specs only).

### 10.10 Reading the clinical summary (2026-12-17)

Built as planned (P10-37 to P10-40, P10-46, §5's summary layout, the tests of M11; Q43 to Q46 as recommended), with these differences, which the plan body above already describes or which are recorded here:

- **One section, "Clinical summary"** (`ClinicalSummary.tsx`), with **Allergies** always shown and **Conditions**, **Medications** and **History** behind one button, "Show conditions, medications and history ({n})" (the count of their entries) and "Hide …", which says whether it is open. The patient page starts it open on a screen at least 48em wide (taken when the page opens, not followed when the window is resized); the consultation page starts it closed at any width. Each part is a region with a level-3 heading.
- **Where:** on the patient page, first after the patient summary, in place of 10.8's notice, for `encounters.read` (everyone else keeps Q47's line); read when the page opens. On the consultation page, right after the header, before **Past consultations**; opening a consultation makes two logged reads, the record and the summary. 10.8's `Allergies` section is gone.
- **Allergies:** the state line ("Allergies not yet asked" with its prompt, or "No known allergies (confirmed {date})"), then every allergy the API sends, inactive ones included. Each shows its substance, its severity as a pill with a word (**Severe** on danger, **Moderate**, **Mild**, **Severity not known**), its category, "Reaction: …", "Since {onset}", its notes, and "Recorded by {name}, {date}". An active severe allergy sits on a danger background. A moved allergy shows **Needs review** and P10-38's sentence instead of the backend's note. An inactive one shows **No longer applies** and "Reason: …".
- **Conditions** show "{description} ({code})", **Active** or **Resolved {date}**, "Since {onset}"; **medications** "{generic} ({brand}) {strength}", the instructions, **Current** or **Stopped {date}**, "Started {date}"; **history** its category ("Hospital stay" for a hospitalisation), the description, "Relative: …" and its date. Every entry ends with who recorded it and when.
- **Days and zones:** recorded days and the "no known allergies" confirmation are shown in the clinic's zone on the patient page and in the branch's zone on the consultation page, like every other time on that page (P10-38 said the clinic's zone).
- **Loading and failure** stay inside the section, under its heading: "Loading the clinical summary…", or "The clinical summary could not be loaded." with the request id and **Try again**, and nothing of the summary.
- **The e2e specs:** `consultations.spec.ts` now expects the nurse to see the summary's allergy state; **not run** (the API was not reachable on 2026-12-17, and before that it predated 5.4a).
- **Files:** `features/clinical-summary/` (`ClinicalSummary.tsx` and its spec, `sections/`), `features/patients/record/PatientPage.tsx`, `features/consultations/record/` (`ConsultationPage.tsx`, `RecordSections.tsx`), their specs, `src/test/clinical-summary.ts` (summary answers, used by four specs), `src/test/consultation-page.tsx` (serves the summary), `tests/e2e/consultations.spec.ts`, and the message catalogues.

Verified (2026-12-17): the new and changed specs failed first for the expected reason; 167 Vitest files, 2544 specs pass (New York) and the Manila pass (1040); lint, format check, typecheck, `api:check`, `tokens:check` and `build` pass; every string is in the catalogue. The patient page chunk is 4.5 kB gzip, the consultation page 12.1 kB. `size` still fails: startup JavaScript 255.0 kB gzip (253.9 after 10.9).

Not verified: anything against an API on 5.4a (seeded summaries, the audit rows); the e2e specs; a browser check; Firefox, WebKit, screen readers and zoom.

### 10.11 Recording in the summary (2026-12-17)

Built as planned (P10-41, P10-42, the recording part of P10-45, the tests of M12; Q48 as recommended), with these differences, which the plan body above already describes or which are recorded here:

- **One add dialog, four forms:** `record/EntryDialog.tsx` draws whichever form it is given, and `record/use-entry-forms.ts` lists each section's fields, limits, required messages and confirmation, so the four dialogs cannot drift apart. So the specs are one file for the four (`EntryDialog.spec.tsx`, every text limit of every form at and past it) and one for **No known allergies**, not one per dialog.
- **The forms:** **Add allergy**: Substance, Category (Medication, Food, Environment, Other; to be chosen), Reaction, Severity (Severe, Moderate, Mild, Not known; starts on Not known, so it is always sent), Onset, Notes. **Add condition**: Description, ICD-10 code, Onset, Notes. **Add medication**: Generic name, Brand name, Strength, Instructions, Started on, Notes. **Add history**: Category (Surgery, Hospital stay, Family, Social, Other), Description, **Relative** (shown only for family, and never sent otherwise, even if typed before), Date, Notes. Required fields carry no "Optional" mark, the others do. A text past its limit says "At most {n} characters." (no field cuts the text); a date that is not accepted yet says "Check this date."; nothing is sent until all is right.
- **Buttons:** **Add allergy** and **No known allergies** / **Confirm again** under the allergies (`encounters.intake`); **Add condition** (`encounters.document`), **Add medication** and **Add history** (`encounters.intake`) under their lists, so behind the "Show conditions, medications and history" button. None on an archived patient (the patient page passes `readOnly`); the consultation page cannot tell, and an archived patient's refusal shows its message.
- **Refusals in the dialog:** field problems under their fields; the summary's own words (P10-45) above the form, the summary read again when P10-45 says so; anything else with its request id and **Try again** by pressing Save again, with the same key. `summary-errors.ts` gained `hasOwnWords` for that choice.
- **No known allergies** asks "Confirm that {patient} has no known allergies?" ("This records that the patient was asked and has no known allergies.", **Confirm**). A `409` says "An allergy is on the list. Take it off the list before confirming no known allergies." and reads the summary again.
- **The ICD-10 format** moved to `src/lib/icd10.ts` (+ spec), now backend 5.5's: a letter; then two digits, a digit and a letter, or a letter and a digit; then an optional dot and up to four more. The diagnosis dialog uses it too, so it now accepts codes such as `C4A.0` and `S72.001A`, as the API does since 5.5 (its message is unchanged). A condition's code is sent in capitals.
- **Files:** `features/clinical-summary/` (`record/` with `EntryDialog.tsx`, `use-entry-forms.ts`, `NoKnownAllergies.tsx` and two specs; `ClinicalSummary.tsx`, `sections/*` (a `footer` for the buttons), `summary-errors.ts`), `src/lib/icd10.ts`, `features/consultations/note/DiagnosisDialog.tsx`, `features/patients/record/PatientPage.tsx`, `features/consultations/record/ConsultationPage.tsx` (the patient's name and `readOnly`), and the message catalogues.

Verified (2026-12-17): the new specs failed first for the expected reason; 170 Vitest files, 2596 specs pass (New York) and the Manila pass (1092); lint, format check, typecheck, `api:check`, `tokens:check` and `build` pass; every string is in the catalogue. `size` still fails: startup JavaScript 256.3 kB gzip (255.0 after 10.10).

Not verified: anything against an API on 5.4a (real saves, the audit rows, a real `CONFLICT_UNIQUE`); a browser check; Firefox, WebKit, screen readers and zoom.

### 10.12 Status changes in the summary (2026-12-17)

Built as planned (P10-43, P10-44, the rest of P10-45, the tests of M13), with these differences, which the plan body above already describes or which are recorded here:

- **The buttons** (`encounters.document`, none on an archived patient): **No longer applies** on an active allergy, **Resolved** on an active condition, **Stopped** on a current medication, and **Entered in error** on every entry not already in error (history has only that one). Each adds "for {entry}" for a screen reader. They sit under the entry; an entry in error has none.
- **One dialog** (`status/StatusChangeDialog.tsx`) asks "Mark {entry} as no longer applying?" (as resolved, as stopped, as entered in error), says what will happen, and has one field: **Reason** or **Why is this entered in error?** (required, at most 500, checked, not cut), or **Resolved on** / **Stopped on** (optional partial date, "It cannot be before the onset ({date})." or "… the start ({date}).", at the coarser precision). **Save** sends it with the entry's `version`; a toast says "Clinical summary updated."
- **Out of date:** after `VERSION_CONFLICT`, `CONFLICT` or `NOT_FOUND` the summary is read again and the dialog says P10-45's text and offers only **Back to the summary**, because its version is stale: the person opens the entry again from the fresh list.
- **Show entries entered in error** is a checkbox at the end of the section, read with the flag (one more logged read); while it is read, the same patient's summary stays on screen (`useClinicalSummary` keeps it as placeholder data, never another patient's or clinic's). Entries in error appear in their own lists (conditions, medications and history behind the button), their name struck through, with an **Entered in error** pill and "Reason: …".
- **Files:** `features/clinical-summary/` (`status/StatusChangeDialog.tsx` and its spec, `ClinicalSummary.tsx`, `sections/*`, `api/clinical-summary.ts` and its spec), and the message catalogues.

Verified (2026-12-17): the new specs failed first for the expected reason; 171 Vitest files, 2610 specs pass (New York) and the Manila pass (1106); lint, format check, typecheck, `api:check`, `tokens:check` and `build` pass; every string is in the catalogue. `size` still fails: startup JavaScript 257.1 kB gzip (256.3 after 10.11).

Not verified: anything against an API on 5.4a; M14 (end-to-end) is still to do; a browser check; Firefox, WebKit, screen readers and zoom.

### 10.13 Writing the prescription (2026-12-17)

Built as planned (P10-48 to P10-51, the tests of M15), with these differences, which the plan body above already describes or which are recorded here:

- **No form library:** the editor keeps its rows in plain state, as the diagnosis dialog does, so API field problems are mapped by hand (`items[1].instructions` to the field `items.1.instructions`, labelled "Medicine 2: Instructions"), not through `applyApiErrors` as first planned.
- **Discard changes** was added (back to what is saved, or to "No prescription"), so a started prescription can be abandoned. A started prescription with nothing typed counts as no change, so it neither stops signing nor asks before leaving.
- **Removing a medicine** asks nothing (nothing is sent until **Save prescription**); removing the prescription asks first. Focus moves to the new medicine's **Generic name**, stays on the moved medicine's move button, and goes to **Add medicine** after a removal.
- **What is not saved** reaches the page's **Not saved** box through the same registration the autosaved fields use (`writes.register`), so a consultation signed meanwhile keeps the typed medicines as text to copy. Signing with unsaved prescription changes stops with the existing "Some of what you typed is not saved. Save it again before signing."
- **Files:** `features/prescriptions/editor/` (`PrescriptionSection.tsx`, `PrescriptionEditor.tsx`, `PrescriptionView.tsx`, `prescription-form-values.ts`, their specs), `consultations/api/encounters.ts` (`useSavePrescription`, `useRemovePrescription`), `consultations/record/use-consultation-writes.ts` (`savePrescription`, `removePrescription`, which reads again on `NOT_FOUND`), `ConsultationPage.tsx` (after Diagnoses), `lists/PastRecord.tsx`, `src/test/encounters.ts` (`prescription: null` on every record, as the API sends it; `prescriptionAnswer`, `medicineAnswer`), and the message catalogues.

Verified (2026-12-17): the new specs failed first for the expected reason (missing module, hooks and section); 173 Vitest files, 2643 specs pass (New York), and a Manila pass run here over `src/lib`, `src/test`, `src/api` and the clinical features including `src/features/prescriptions` (79 files, 1139 specs; CI's own Manila step covers `src/lib` and `src/test`); lint, format check, typecheck, `api:check`, `tokens:check` and `build` pass; every string is in the catalogue. `size` still fails: startup JavaScript 258.1 kB gzip (257.1 before).

Not verified here (M20 later ran the writing, signing and printing against the real API; see its "As Built"): **Leave without saving?** with unsaved prescription changes (it uses the same check as signing, which is tested, but no spec navigates away); a browser check, Firefox, WebKit, screen readers and zoom.

### 10.14 Printing (2026-12-17)

Built as planned (P10-52 to P10-54, the tests of M16), with these differences, which the plan body above already describes or which are recorded here:

- **Route and button:** `/consultations/$encounterId/prescription` (`routes/_app/_clinic/consultations/$encounterId_.prescription.tsx`, under the existing `encounters.read` gate). **Print prescription** is a link styled as a button (`AppButtonLink`), so nothing is read until the page opens. In the editor, with unsaved changes it is a button that shows "Save the prescription first. The printout shows what is saved."; there is none before the first save. A voided consultation and a past record (read in place) have none.
- **Paper:** the existing `PrintPage` and `index.css` knew A4 and half letter; they now also know A5 and letter (named pages `a5` 10 mm margin, `letter` 8.5 × 11 in, 15 mm margin), and `PrintPage` drops its own padding on paper so the page margin is the only margin. The app shell, the heading, the paper line and the buttons carry `print:hidden`, so only the sheet prints. The page also says "Print on half letter paper (5.5 × 8.5 in)." and the like.
- **Fail-safe mark:** besides `isDraft` and `isSpecimen`, a document with no prescription number is marked "DRAFT – not a valid prescription" too, and never shows a number unless it is issued. The mark is at the top, at the foot and (as decoration) across the page.
- **Dates:** the sheet's date is the API's calendar day shown as "Dec 7, 2026" through `formatPlainDate` (no time zone involved).
- **Errors on the print page:** `NOT_FOUND` and `VALIDATION_FAILED` (a broken address) say "There is no prescription to print."; `CONFLICT`, that the consultation was voided; anything else the shared error with request id and **Try again**.
- **Files:** `features/prescriptions/api/print.ts`, `print/PrescriptionPrintPage.tsx`, `print/PrescriptionSheet.tsx` and their specs, `editor/PrescriptionEditor.tsx`, `PrescriptionView.tsx`, `PrescriptionSection.tsx` (the buttons), `design-system/patterns/print-page.tsx` and its spec, `src/index.css`, the route file and `routeTree.gen.ts`, `src/test/prescription-print.ts`, and the message catalogues.

Verified (2026-12-17): the new specs failed first for the expected reason (missing modules, papers, route and buttons); 175 Vitest files, 2678 specs pass (New York), and a Manila pass run here over `src/lib`, `src/test`, `src/api`, the clinical features and `src/design-system/patterns` (86 files, 1225 specs); lint, format check, typecheck, `api:check`, `tokens:check` and `build` pass; every string is in the catalogue. `size` still fails: startup JavaScript 261.6 kB gzip (258.1 before); the largest lazy chunk is 21.1 kB.

**Found afterwards (2026-12-17):** printed from Chromium, Lourdes Navarro's one-medicine draft takes 3 pages (two half letter, one blank letter page), because the sheet uses screen type sizes, the app's page padding prints around it, and only the sheet carries the paper size. It was fixed in 10.14a ([10-prescription-print.md](10-prescription-print.md)); the paper line and the sheet described above are the 10.14a versions.

Not verified: **printing itself in a browser** (that `@media print` leaves only the sheet, that each paper size is honoured, how the page-wide draft mark looks on paper) and the signature image on a real print; anything against the real API (M20); Firefox, WebKit, screen readers and zoom. jsdom has no print layout, so the specs check the structure and the classes, not the paper.

### 10.15 Prescription settings (2026-12-17)

Built as planned (P10-55 to P10-58, the tests of M17), with these differences:

- **Access:** the page is `/practitioners/$profileId/prescriptions`. It has no `RequirePermission`, because the rule has two parts (the doctor themselves with `encounters.sign`, or `practitioners.manage`). The page applies it itself (`settings-access.ts`, also used by the practitioner page's **Prescription settings** button) and shows "no access" before asking for anything.
- **Warning:** the warning of P10-56 is shown to the doctor and to anyone who manages practitioners. Its link to **My signature** was added in 10.16, for the doctor themselves.
- **Lines:** a blank header line is refused with "Enter the line or remove it." (the API refuses it too). **Add line** goes away at three lines and a note says why. Each line has a **Remove line N** button.
- **Conflict:** `VERSION_CONFLICT` reads the template again (the page then has the new `version`), keeps what was typed, and says "Someone else saved these settings first." with "What you typed is still here. Check it, then save again."
- **Specimen:** the branches offered are the ones the doctor's schedule names, or every active branch when there is no schedule (the same rule as the practitioner page). The specimen is not kept after the page is left (`gcTime: 0`, no refetch on focus), because it can carry the stored signature image. It is read again after a save and when the branch changes.
- **Branch phone:** the branch form has **Contact phone** (new and edit). `contact-phone.ts` and its spec moved to `src/features/clinic/` (`plans/05-staff-and-account.md` is corrected). The branch page shows the number or "Not set".
- **Files:** `prescriptions/api/template.ts`, `prescriptions/settings/` (`PrescriptionSettingsPage.tsx`, `PrescriptionSpecimen.tsx`, `template-form-values.ts`, `settings-access.ts` and specs), the route file and `routeTree.gen.ts`, `PractitionerPage.tsx`, `clinic/branches/BranchForm.tsx`, `BranchPage.tsx`, `NewBranchPage.tsx`, `src/test/prescription-print.ts` (`templateAnswer`, `specimenDocument`), and the message catalogues.

Verified (2026-12-17): the new specs failed first for the expected reasons (missing modules and fields); 178 Vitest files, 2770 specs pass (New York), and a Manila pass over `src/lib`, `src/test`, `src/api`, the clinic, practitioner and prescription features and `src/design-system/patterns` (83 files, 1135 specs); lint, format check, typecheck, `api:check`, `tokens:check`, `i18n:extract` and `build` pass. `size` still fails: startup JavaScript 264.2 kB gzip (261.8 before).

Not verified: anything against the real API. An end-to-end run would save the seeded doctor's template, which is the dev data of Sunrise Clinic; it is left to M20, which runs in a clinic the spec creates. Also not checked: Firefox, WebKit, screen readers and zoom.

### 10.16 The doctor's signature (2026-12-17)

Built as planned (P10-59, P10-60, the tests of M18), with these differences:

- **Where:** **My signature** is a section of the prescription settings page (anchor `#my-signature`). For someone who manages practitioners and is not the doctor, the page shows a **Signature** section with only **Remove signature**, and only while the template says `hasActiveSignature`; the image is never read for them.
- **Dialog:** a **Draw / Upload a picture** choice, the drawing area (600 × 200 px, transparent background, for a finger, pen or mouse) with **Clear**, or a file input for a PNG or JPEG. A picture is turned into a PNG in the browser, scaled into 100 to 2 000 by 30 to 1 000 px, and made smaller (by three quarters at a time) until it is under 200 KB. The upload is shown before saving. Then **Current password** and **Save signature**. The dialog is only mounted while open, so closing it drops the picture and the password.
- **Messages:** a refusal to wait is "Please wait {n} minutes before trying again." counting down, from the shared `useRateLimitReason` and `ActionWithReason` (the plan's "Too many attempts. Try again in {n} minutes." was replaced by it, to match the account forms). `NOT_A_PRACTITIONER` says "Your practitioner profile is not active, so a signature cannot be stored." (the shared message is about booking appointments). The three `imageBase64` problems have their own words (a PNG or JPEG; at most 200 KB; 100 to 2,000 by 30 to 1,000 pixels).
- **After a change:** storing or removing a signature reads the template again (so the warning of P10-56 follows) and the specimen again.
- **Removing:** `404` shows "No signature was stored." and reads the signature again for the doctor.
- **The drawing area** is a `role="img"` box around a hidden canvas (a canvas with pointer handlers cannot carry the role itself); the upload is the way for a keyboard or single-pointer user.
- **Files:** `prescriptions/api/signature.ts`, `prescriptions/signature/` (`MySignature.tsx`, `SignatureDialog.tsx`, `SignaturePad.tsx`, `signature-image.ts` and specs), `settings/PrescriptionSettingsPage.tsx` (the two sections and the link), `src/test/prescription-print.ts` (`signatureAnswer`) and the message catalogues.

Verified (2026-12-17): the new specs failed first for the expected reasons (missing modules); 182 Vitest files, 2825 specs pass (New York), and a Manila pass over the clinical features (87 files, 1190 specs); lint, format check, typecheck, `api:check`, `tokens:check`, `i18n:extract` and `build` pass. `size` still fails: startup JavaScript 265.9 kB gzip (264.2 before). In Chromium against the local dev API and server, with the save request cancelled so nothing was stored: a stroke draws (2 056 inked pixels), a 4032 × 3024 JPEG becomes a PNG under 200 KB (422 × 317 for that noisy test picture), a 50 × 20 picture is refused as too small, and Cancel closes the dialog.

Not verified: storing a signature for real (it would replace the seeded doctor's signature in Sunrise Clinic's dev data), so the real API's refusals (`PASSWORD_INCORRECT`, `429`) are only tested against mocks; that is left to M20. Also not checked: a finger on a touch screen, Firefox, WebKit, screen readers and zoom.

### 10.17 Signing with a prescription (2026-12-17)

Built as planned (P10-61, P10-62, the tests of M19), with these differences:

- **One text, two places:** the warning above **Sign consultation** and the refusal after a `422` share `SigningProblem` (`prescriptions/SigningReadiness.tsx`). The refusal adds "Nothing was signed."; the warning does not.
- **Failed reads show nothing:** if the template or the practitioner profile cannot be read, no warning appears and the button works; the server still decides.
- **After a refusal:** the page reads the doctor's template and the practitioners again, so the warning matches the fix. The consultation is not read again: its `version` is unchanged, and signing again sends the same one.
- **Files:** `prescriptions/SigningReadiness.tsx` (+ spec), `consultations/signing/SignButton.tsx` (+ spec), and the message catalogues.

Verified (2026-12-17): the new specs failed first for the expected reasons; 183 Vitest files, 2839 specs pass (New York), and the Manila pass (88 files, 1204 specs); lint, format check, typecheck, `api:check`, `tokens:check`, `i18n:extract` and `build` pass. `size` still fails: startup JavaScript 266.1 kB gzip (265.9 before).

Not verified: the real API's two `422` refusals. That needs a clinic with a doctor without a PRC number or signature, and is left to M20.

### M20: prescription end-to-end (2026-12-17)

`tests/e2e/prescriptions.spec.ts` (Chromium, 8 specs, one clinic it creates; Sunrise is only read) passed against the real API. It covers the writing, reordering, saving, both sign refusals with the warning, the owner adding the PRC number, the doctor storing a signature (a generated PNG, password again), signing and `RX-000001`, the print page (a `data:` image, one print read and none on focus, axe and no sideways scroll at 1280 and 360 px), the header line, the hand line and the branch phone on the specimen, and the owner removing the signature without a signature read.

Differences from the plan above:

- **Sunrise part:** the spec only checks that reception and the owner get `403` for a Sunrise prescription. Printing the seeded `RX-000001` and the draft, the DRAFT mark and the print-media check stay in `prescription-print.spec.ts`. Lakeside's owner has no prescription permission (so its answer is `403`, not "not found"); the "not found" check uses the new clinic's doctor instead.
- **Printed `embedded`:** the spec checks the signature `<img>` with a `data:` address on the sheet, not the API's `signatureLine` field.
- **Specimen phone:** the check matches the digits loosely, not the exact format.

Setup: the API must run with `MAIL_TRANSPORT=file`. I ran a second instance on port 3000 (the preview's API address), with `CORS_ALLOWED_ORIGINS` and `APP_PUBLIC_URL` set to `http://localhost:4173`, on the same dev database, and stopped it afterwards. The invitation limit (5 acceptances per 15 minutes per address, 2 a run) needed a restart of that instance between runs. The run left one new "E2E Consultations ..." clinic behind (more from the first, failed attempts).

Not verified: Firefox, WebKit and the phone project (the spec skips them, as `consultation-writing.spec.ts` does); a second clean run (the limit blocked it); a real print dialog.

