# 10.18 to 10.22: Sharing a signed prescription

Status: **approved** (2026-12-18) with the recommended answers to Q61 to Q68 (§8). **10.18 to 10.22 are built and M26 passed on Chromium** (2026-12-18, see "As Built"). It adds to [10-consultations.md](10-consultations.md) (prescriptions 10.13 to 10.17) and [10-prescription-print.md](10-prescription-print.md) (the one-page print).

Backend: **available** since 2026-12-17, sub-phases 5.5d-1 to 5.5d-3. The guide is [docs/prescription-sharing-integration.md](../docs/prescription-sharing-integration.md). Error codes are in [docs/error-codes.md](../docs/error-codes.md) ("Phase 5.5d codes"). The public routes are in [docs/authorization.md](../docs/authorization.md). Shapes are in `docs/openapi.json` (tags `encounters` and `public`).

## 1. What the backend gives

A signed prescription can reach the patient without paper. The API does not talk to Messenger or Viber. The phone's share sheet does, so every app on the phone works.

| Part | Call | Answer |
| ---- | ---- | ------ |
| PDF | `GET /encounters/:encounterId/prescription/pdf` | The issued prescription as `application/pdf` (about 20 KB). Logged on every download. |
| Email | `POST /encounters/:encounterId/prescription/email` `{ to?, message? }` with `Idempotency-Key` | `202 { queuedAt, to }`. The clinic emails the PDF. 20 a user per hour. |
| Share link | `POST`, `GET`, `DELETE /encounters/:encounterId/prescription/share-link` | `{ url, createdAt, expiresAt }`, or `null`. One active link, 30 days. `POST` answers the active link if there is one. |
| QR on print | `verificationUrl` in `GET …/prescription/print` | The active link, or `null`. Always `null` on a draft and a specimen. |
| Public page | `GET /public/prescriptions/:token`, `…/pdf` | `{ status: 'valid', expiresAt, prescription }`, with no sign-in. Every refusal is the same `404`. 30 requests a minute from one address. |

Who may: `encounters.read` (doctor and nurse by default), and only on a **signed** consultation. On a draft every call answers `409 PRESCRIPTION_NOT_ISSUED`. Anyone with the link may open the public page.

Two new error codes: `PRESCRIPTION_NOT_ISSUED` (409) and `PATIENT_EMAIL_MISSING` (422).

## 2. What the app has today

Checked in the code on 2026-12-18:

- `docs/openapi.json` and `src/api/schema.d.ts` have the seven new routes.
- (Fixed by 10.18.) Before it, the two new error codes broke typecheck and `error-messages.spec.ts`, and the test fixtures had no `verificationUrl`.
- The signed prescription is shown by `PrescriptionView` (`src/features/prescriptions/editor/`). It is used on the consultation page and in a past record (`PastRecord.tsx`). Before 10.18 its only action was **Print prescription**.
- The consultation answer has no patient email. The patient read (`GET /patients/:patientId`, `usePatient`) has it.
- The API client is `openapi-fetch`, which can read a body as a `Blob` (`parseAs: 'blob'`). 10.18's PDF is the first call to use it.
- Creating requests use `createIdempotentAction()` (`src/api/idempotency.ts`).
- Public pages (`login.tsx`, `reset-password.tsx`) sit at the root of `src/routes/`, outside `_app`. Every page load first runs the session boot (`POST /auth/refresh`), even a public one.
- The web server (`docker/nginx/default.conf.template`) sets a CSP with `img-src 'self' data:` but no `Referrer-Policy` and no `X-Robots-Tag`.
- `VITE_ERROR_REPORTING_DSN` exists in `src/config/env.ts`, but nothing sends error reports yet.
- Startup JavaScript was 266 kB gzip against a 170 kB budget when this plan was written; it is under budget since 2026-12-18 (plans/02-design-system.md §16). Lazy chunks are limited to 100 kB each.
- No QR library is installed.

## 3. Decisions (fixed by the guide or by our rules)

| # | Decision | Why |
| - | -------- | --- |
| PS-1 | **Only on a signed prescription, only with `encounters.read`.** The controls are hidden on a draft, a voided consultation and the specimen. A draft is still printed from the print page, marked. | Every call refuses a draft. Hide what a role can never do. |
| PS-2 | **The PDF is fetched only when the person asks**, never in advance and never cached. It lives in a variable for one action, then is dropped. A download link's object URL is revoked as soon as the download starts. | Each download is logged as a read of the medical record. It is health data (P10-63). |
| PS-3 | **Two error codes get messages** from `docs/error-codes.md`: "This prescription is not issued yet. Sign the consultation first." and "This patient has no email address. Add one to the patient, or enter the address to send to." | The contract has them. The build needs them. |
| PS-4 | **The share link is a secret.** It is kept in component state only: never in the address bar of a staff page, a title, a toast, a log or browser storage. The toast says "Link copied.", never the link. | Whoever has it can open the prescription. |
| PS-5 | **Each email Send has its own idempotency key**, reused only when that same send is retried after a timeout or network error. | Without it a retry sends a second email. |
| PS-6 | **Warnings next to the actions:** "Check the recipient before sending." (Share) and "Check the address before sending." (Email). | The guide asks for both. Once sent, it is out of the clinic's control. |
| PS-7 | **`AbortError` from the share sheet shows nothing.** The person closed it. | The guide. |
| PS-8 | **The public page `/rx/$token` sits outside the app shell:** no menus, no clinic picker, no sign-in. It shows a "Verified" banner, the sheet (the same `PrescriptionPages` as the print page, read-only), the expiry, **Download PDF** and (Q65) **Print**. | The guide, part E. |
| PS-9 | **The public page shows one message for every refusal:** "This link is not valid. Ask the clinic for a new one." `429` shows "Too many tries. Wait a minute and try again." | The API does not tell the cases apart, on purpose. |
| PS-10 | **The public page leaks nothing.** While it is shown, it adds `<meta name="referrer" content="no-referrer">` and `<meta name="robots" content="noindex">`. The web server sends `Referrer-Policy: no-referrer` and `X-Robots-Tag: noindex` for `/rx/`. No third-party content (the CSP already blocks it). The answer lives only in page state (`gcTime: 0`, no retry on `404`, no refetch on focus). | The token is in the URL. |
| PS-11 | **Error reports never carry an `/rx/` address.** Nothing reports errors today. When a reporter is added, it must drop or mask `/rx/…` to `/rx/[token]`. This rule goes in `AGENTS.md`. | The guide. |
| PS-12 | **The public route is its own lazy chunk**, under the 100 kB budget. It reuses the print sheet code and nothing from the staff screens. | It must load on a cheap phone over mobile data. |
| PS-13 | **The QR is drawn in the browser as SVG** (fits `img-src 'self' data:`, no runtime styles), in the sheet's footer with "Scan to verify" and the host name. It appears only when `verificationUrl` is set. The QR library is in the sheet's lazy chunk, never in the startup JavaScript. | The guide, part D. |
| PS-14 | **Printing stays in the browser** (P10-54, 10.14a). The API's PDF is for sharing and downloading only. | Drafts need the browser sheet anyway, and 10.14a was just tuned. The guide's decision 4. |

## 4. Sub-phases

Each is usable on its own. The order follows the guide's S1 to S5, with the contract catch-up first because the build is broken.

| Sub-phase | Milestone | Who | What it delivers |
| --------- | --------- | --- | ---------------- |
| 10.18 Contract catch-up, share and download (built) | M21 | doctor, nurse | The two error messages, `verificationUrl` in the fixtures (the build is green again). **Share…** and **Download PDF** on a signed prescription. |
| 10.19 Email to the patient (built) | M22 | doctor, nurse | **Email to patient**: a dialog with To (the patient's email filled in) and Message. |
| 10.20 Share link (built) | M23 | doctor, nurse | **Share link**: its state, **Copy link**, the expiry, **Revoke link**. |
| 10.21 The public page (built) | M24 | anyone with the link | `/rx/$token`: the verified banner, the sheet, Download PDF, Print, one `404` message. The web server headers. |
| 10.22 QR on the printout (built) | M25 | doctor, nurse | "Scan to verify" with a QR on the printed sheet when a link is active. |
| End-to-end (passed) | M26 | | The real API, Chromium, a clinic the spec creates. |

10.20 and 10.21 belong together: a link without its page leads nowhere. Build 10.21 right after 10.20.

### 10.18 Contract catch-up, share and download

- `src/api/errors.ts` and `src/api/error-messages.ts`: the two codes and their messages (PS-3). Run `npm run i18n:extract`.
- `verificationUrl: null` in `src/test/prescription-print.ts` and `tests/e2e/fixtures/prescription-document.ts`.
- `prescriptions/api/pdf.ts`: `downloadPrescriptionPdf(encounterId)`, which reads the body as a `Blob` through the API client. It is a mutation (on press), not a query (PS-2).
- `src/lib/download.ts`: `saveBlob({ blob, fileName })`. It creates an object URL, clicks a hidden link and revokes the URL.
- `prescriptions/sharing/SendPrescription.tsx`: a **Send to the patient** group under the signed prescription (Q61). The buttons:
  - **Share…** (only when `navigator.canShare` accepts a PDF file): it fetches the PDF, then opens a small dialog. The dialog's **Send** calls `navigator.share` at once, so the browser still sees a user gesture (Q62). It shows "Check the recipient before sending."
  - **Download PDF**: it fetches and saves `RX-000123.pdf`.
- Errors: `409 PRESCRIPTION_NOT_ISSUED` and `CONFLICT` read the consultation again. A `500` shows the message with its request id and **Try again**.
- **Tests (M21):**
  - `error-messages.spec.ts` passes again (it fails now: the failing test exists).
  - `pdf.spec.ts`: the request path, the blob, no caching.
  - `SendPrescription.spec.tsx`: hidden on a draft, for a role without `encounters.read`, and on a voided consultation. Share is hidden when `canShare` is missing or refuses files. Share fetches once and sends the file named after the number. `AbortError` shows nothing. A `NotAllowedError` shows "Your browser stopped the share. Press Send again." Download saves the file and revokes the URL. One PDF request per press. axe.

### 10.19 Email to the patient

- `prescriptions/api/email.ts`: `useEmailPrescription()`, with `createIdempotentAction()` (PS-5).
- `prescriptions/sharing/EmailDialog.tsx`: **To** (filled with the patient's email from `usePatient`, read when the dialog opens) and **Message** (optional, at most 500 characters). If the patient has no email, the field is empty and the dialog says "This patient has no email address." It shows "Check the address before sending." Then **Send email**.
- After `202`: the dialog closes and a toast says "Sent to {to}." (`to` from the answer).
- Errors: `400` at its field. `422 PATIENT_EMAIL_MISSING` at **To**. `429` with the countdown (`useRateLimitReason`). `409 IDEMPOTENCY_KEY_REUSED` cannot happen with PS-5. A network error or timeout keeps the key, so **Send email** again is safe.
- Q63: the button shows on every device.
- **Tests (M22):** the address filled in, changed, or empty. The message limit. The body always carries `to` as shown in the field, so what the person saw is where it goes. One key per Send, the same key on a retry after a network error. Each error at its place. The patient read happens only when the dialog opens. axe.

### 10.20 Share link

- `prescriptions/api/share-link.ts`: `useShareLink(encounterId)` (the `GET`, only while the dialog is open, `gcTime: 0`), `useCreateShareLink()` (`POST`), `useRevokeShareLink()` (`DELETE`).
- `prescriptions/sharing/ShareLinkDialog.tsx` (Q64): **Share link** opens a dialog that reads the link's state.
  - No link: "There is no link yet. A link opens this prescription without signing in, for 30 days." and **Create and copy link**.
  - A link: "Link active until {date}" (clinic time zone), **Copy link**, **Revoke link**.
  - Copy: `navigator.share({ url, title })` where it exists, otherwise the clipboard, then "Link copied." (PS-4).
  - Revoke asks first: "Anyone who has this link will no longer be able to open the prescription." `404` (already gone) reads the state again.
- **Tests (M23):** no read until the dialog opens. Create, then copy (both ways). The URL never in a toast, the address bar or the title. Revoke asks, then clears. Two windows: the second gets the same link. axe.

### 10.21 The public page

- Route `src/routes/rx.$token.tsx`, lazy (PS-12), outside `_app`. It must work with no session, and with a staff session of any clinic.
- `src/features/prescription-public/` (a new feature, kept apart so the chunk stays small): `api/shared-prescription.ts` (`GET` and the PDF, PS-10 query options) and `SharedPrescriptionPage.tsx`, which renders the two meta tags while shown. The API client sends no `Authorization` and no `X-Expected-Tenant-Id` to `/api/v1/public/*`.
- What it shows (PS-8, PS-9): "Verified: issued by {clinic} on {date}" with the number; the sheet; "This link works until {expiry}" (Q66 for the time zone); **Download PDF** (the public PDF, PS-2); **Print** (Q65).
- The session boot runs first on every page today. If the API cannot be reached, the boot error shows before the page. That is acceptable, because the page could not load anyway. A signed-out boot is quick.
- Web server: a `location /rx/` with `Referrer-Policy: no-referrer` and `X-Robots-Tag: noindex`, plus the same CSP and cache headers as `/`. `scripts/docker-files.spec.ts` checks it.
- `AGENTS.md`: the rule of PS-11.
- **Tests (M24):** the page with no session; the banner, sheet and expiry; one message for `404` whatever the case; `429`; the meta tags added and removed; no tenant header; no retry on `404`; Download fetches the public PDF on press only; the route is outside the shell (no navigation, no user menu); the token never in the title. The docker spec for the headers. `npm run size`: the route's chunk is under 100 kB. axe at 360 px.

### 10.22 QR on the printout

- `prescriptions/print/VerificationQr.tsx`: draws `verificationUrl` as an SVG QR, about 20 mm, error correction M, "Scan to verify" and the host name below. The library (`qrcode`, Q67) comes with the sheet's lazy chunk.
- `SheetPage.tsx`: the QR in the footer when `verificationUrl` is set. The page measuring of 10.14a includes it, so the one-page rule holds.
- **Tests (M25):** no QR when `verificationUrl` is `null` (drafts, specimens); a QR whose SVG encodes the URL; the caption and host; The e2e print spec checks one page with the QR in Chromium (jsdom has no layout, so a unit test cannot).

### M26: End-to-end (real API)

Chromium, `tests/e2e/prescription-sharing.spec.ts`. Reads only in Sunrise; every write in a clinic the spec creates (as `prescriptions.spec.ts`, which already makes a signed `RX-000001` there).

1. Sunrise, read only: the seeded `RX-000001` downloads a PDF (`%PDF` at the start, named `RX-000001.pdf`). The seeded share link (read with `GET`, never created or revoked) opens `/rx/…` in a context with no session, with the banner. A made-up token shows "not valid". Reception and the owner see no Send group. Lourdes Navarro's draft shows no Send group.
2. The created clinic: email the prescription to the patient's address (the API with `MAIL_TRANSPORT=file`: one email with a PDF attachment, and no medicine name in its text). Create a link, open it signed out, revoke it, and the same link shows "not valid". The print page shows the QR while the link is active.
3. The response headers of `/rx/` against the nginx image (`web-prod`): `Referrer-Policy` and `X-Robots-Tag`. `vite preview` sends only the CSP, so the e2e preview server cannot check them.

**Not testable here:** the share sheet itself (headless browsers have none). That needs a real phone (Android Chrome, iOS Safari), checked by hand: Messenger, Viber and Gmail receive the PDF.

## 5. Code layout (planned)

```
src/features/prescriptions/
  api/pdf.ts, email.ts, share-link.ts   (+ specs)
  sharing/SendPrescription.tsx          the group of buttons (10.18 to 10.20)
  sharing/ShareDialog.tsx                Share… then Send (10.18)
  sharing/EmailDialog.tsx                (10.19)
  sharing/ShareLinkDialog.tsx            (10.20)
  print/VerificationQr.tsx               (10.22)
src/features/prescription-public/        the public page (10.21): api/shared-prescription.ts, SharedPrescriptionPage.tsx
src/routes/rx.$token.tsx
src/lib/download.ts                      saveBlob (10.18)
tests/e2e/prescription-sharing.spec.ts   (M26)
```

## 6. Acceptance

- The build is green after 10.18 (typecheck, every spec).
- No PDF, email or link request the person did not ask for.
- The share link never appears outside its dialog and the clipboard or share sheet.
- `/rx/$token` works signed out, says one thing for every refusal, and sends no referrer.
- A printed prescription with an active link has its QR, and 1, 4 or 6 medicines still print on one page.
- Everything passes axe at 1280 and 360 px.

## 7. Backend dependencies

- **D-39** (_optional_): **the branch time zone in the public answer** (`GET /public/prescriptions/:token`), so the public page can show the expiry in the clinic's time. Until then, see Q66.

## 8. Questions (decided 2026-12-18: the product owner accepted the recommendation of each)

| # | Question | Recommended | Alternative |
| - | -------- | ----------- | ----------- |
| Q61 | Where do Share, Download, Email and Copy link go? | **Under the signed prescription on the consultation page**, as a "Send to the patient" group of secondary buttons next to **Print prescription**. Not in a past record and not on the print page. | Also on the print page; or one "Share" menu. |
| Q62 | How is the share sheet's gesture handled? | **Two taps:** **Share…** fetches the PDF and opens a small dialog; its **Send** opens the share sheet at once. | Fetch on the first tap and call share straight away (fails on Safari after a slow fetch). |
| Q63 | Is Email offered on every device? | **Yes.** It works on desktop Firefox too, and the patient gets it from the clinic. | Only where the share sheet cannot send files. |
| Q64 | Does **Share link** read the link first? | **Yes:** the dialog reads the state (`GET`) when opened, and creates the link only on **Create and copy link**. | Create (or get) the link on the first tap (`POST`). |
| Q65 | Does the public page offer Print? | **Yes**, the same print styles as the staff print page. | Download PDF only. |
| Q66 | In which time zone does the public page show the expiry? The answer has no time zone. | **Ask the backend for the branch time zone (D-39).** Until then, show the date in the visitor's device time zone with the zone named ("until Jan 16, 2027, 3:15 PM GMT+8"). This is a recorded exception to "never the computer's zone", for a page with no clinic. | Show only "valid for 30 days from {issue date}". |
| Q67 | Which QR library? | **`qrcode`** (the one the backend uses, so both QRs match), loaded lazily by the print page and the public page only. Its size is not measured yet: 10.22 checks it against the 100 kB lazy budget, and falls back to a smaller library if it does not fit. | A smaller library such as `qrcode-generator`. |
| Q68 | Print the API's PDF instead of the browser sheet? | **No** (PS-14). | Yes: one layout, but drafts still need the sheet. |

## 9. Not in this plan

- A delivery or bounce status for emails, server-side SMS or Viber, short links, several links per prescription, a different link lifetime, a digitally signed PDF (not in the API).
- Sharing a draft (the API refuses it).
- Bringing the startup JavaScript under its budget (a separate task, done on 2026-12-18: plans/02-design-system.md §16).

## 10. As Built

### 10.18 Contract catch-up, share and download (2026-12-18)

Built as planned (PS-1 to PS-3, PS-6, PS-7, Q61, Q62, the tests of M21), with these differences:

- **The group:** "Send to the patient" (a `role="group"` with an `h3`) sits inside the Prescription section, under **Print prescription**. `PrescriptionView` takes it as children, so a past record shows none. It shows when the consultation is `finalized`, the prescription has a number, and the session has `encounters.read`.
- **Share…** shows only where `navigator.canShare` accepts a PDF file (tested once with an empty probe file). The dialog is "Share prescription {number}", with "Choose the app and the person in the next step.", the warning, **Cancel** and **Send**. Closing the share sheet (`AbortError`) closes the dialog with no message. `NotAllowedError` says "Your browser stopped the share. Press Send again." Any other failure says "The share sheet could not open. Use Download PDF instead." Errors are recognised by their `name`, because a `DOMException` is not an `Error` everywhere.
- **While the PDF is fetched** the pressed button says "Preparing…".
- **A failed PDF** shows the shared error box with its reference. There is no **Try again** button: pressing Share or Download again does the same. `PRESCRIPTION_NOT_ISSUED` and `CONFLICT` also read the consultation again.
- **No caching:** `usePrescriptionPdf` is a mutation with `gcTime: 0`, and its result is never read from the cache. `saveBlob` (`src/lib/download.ts`) clicks a hidden link and revokes the object URL on the next turn, because some browsers start the download only after the click returns.
- **No separate `pdf.spec.ts`:** the request (path, tenant header, one request per press, none before) is tested through the real consultation page in `SendPrescription.spec.tsx`.
- **Files:** `src/api/errors.ts`, `src/api/error-messages.ts`, `src/lib/download.ts` (+ spec), `prescriptions/api/pdf.ts`, `prescriptions/sharing/SendPrescription.tsx` (+ spec) and `ShareDialog.tsx`, `prescriptions/editor/PrescriptionView.tsx` and `PrescriptionSection.tsx`, the two print fixtures (`verificationUrl: null`), and the message catalogues.

Verified (2026-12-18): the new specs failed first for the expected reasons (the two missing messages, a missing module, no group); 185 Vitest files, 2856 specs pass (New York), and the Manila pass (90 files, 1221 specs); lint, format check, typecheck, `api:check`, `i18n:extract` and `build` pass. `size` still fails: startup JavaScript 266.7 kB gzip (266.1 before). In Chromium against the local dev API and server, as `nurse@sunrise.test` (one logged read, nothing changed): the group shows under the signed prescription of Angela Reyes (now `RX-000003` in the seed), with Download PDF only (headless Chromium on Linux has no share sheet). Download saved `RX-000003.pdf` (19 KB, starting `%PDF-`), with one PDF request, none before the press, no link left in the page, and no CSP violation.

Not verified: the share sheet on a real phone (Android Chrome, iOS Safari) and which apps take the PDF; Firefox, WebKit and screen readers. Those are checked by hand with M26.

### 10.19 Email to the patient (2026-12-18)

Built as planned (PS-5, PS-6, Q63, the tests of M22), with these differences:

- **Reading the patient's email:** `usePatientEmail` (`prescriptions/api/email.ts`) reads `GET /patients/:patientId` when the dialog opens, only with `patients.read`, in the clinic the dialog was opened in, and keeps only the email (`select`, `gcTime: 0`). While it reads, the dialog says "Loading the patient's email…". Without `patients.read` nothing is read and **To** starts empty. When the patient has none, **To** is empty with the hint "This patient has no email address."
- **The form:** **To**, **Message** (optional, at most 500 characters, a count from 400, the hint "Shown above the standard text, for example: Please take the first dose tonight."), the warning, **Cancel** and **Send email**. Before sending, a blank address says "Enter the email address to send to." and one without an `@` says "Enter a valid email address."; nothing is sent. A message of only spaces is left out of the body.
- **The key:** one `createIdempotentAction()` per open dialog. It keeps the key until a send succeeds. The API remembers only successful requests, so after a refusal (a wrong address, for example) the corrected address can go with the same key.
- **Answers:** `202` closes the dialog with "Sent to {to}." (the address from the answer). `400` puts each problem at its field and in the summary. `422 PATIENT_EMAIL_MISSING` goes to **To**. `429` makes **Send email** unavailable with the shared countdown ("Please wait 1 minute before trying again."). Anything else shows the shared failure box (with the clinic-switch message for `TENANT_MISMATCH`).
- **Files:** `prescriptions/api/email.ts`, `prescriptions/sharing/EmailDialog.tsx` (+ spec), `SendPrescription.tsx` (the button; it now takes the patient's id), `PrescriptionSection.tsx`, and the message catalogues.

Verified (2026-12-18): the 11 new specs failed first (no **Email to patient**); 186 Vitest files, 2867 specs pass (New York), and the Manila pass (91 files, 1232 specs); lint, format check, typecheck, `i18n:extract` and `build` pass. `size` still fails: startup JavaScript 267.0 kB gzip (266.7 before). In Chromium against the local dev API and server, as `nurse@sunrise.test`, with the email request answered in the browser so nothing was queued: **To** was filled with Angela Reyes's real email, axe found nothing in the dialog, the request carried `to`, `message` and an idempotency key, the toast said "Sent to angela.reyes@patients.test.", and there was no CSP violation. At 360 px, **Send email** is not full width while **Cancel** is (the shared `ActionWithReason` wrapper, as in the signature dialog).

Not verified: a real email (the dev API uses `MAIL_TRANSPORT=log`; M26 sends one through a file-mail API in a clinic it creates, and checks the attachment and that no medicine is named), Firefox, WebKit and screen readers.

### 10.20 Share link (2026-12-18)

Built as planned (PS-4, Q64, the tests of M23), with these differences:

- **Copy and send are two buttons.** The plan had **Copy link** open the share sheet where there is one. A button named "Copy" that opens a sheet would surprise people, so **Copy link** always copies to the clipboard, and **Send link…** (only where `navigator.share` exists) hands the link to the share sheet with the title "Prescription {number}". Closing the sheet says nothing.
- **The link is shown in the dialog**, in a read-only **Link** field with the hint "Anyone who has it can open the prescription without signing in." When copying fails (Safari can refuse it after the create request), the dialog says "The link could not be copied. Select it in the Link field and copy it."
- **The dialog:** "Share link for {number}", with "Send it as text in any app. It works for 30 days, until you revoke it." No link: the plan's text and **Create and copy link**. A link: "Link active until {date}" in the branch's time zone (passed down from the consultation page), the field, **Copy link**, **Send link…** and **Revoke link**.
- **Revoke** asks "Revoke this link?" with "Anyone who has this link will no longer be able to open the prescription. You can make a new link afterwards." Then "Link revoked." and the dialog offers **Create and copy link**. A `404` (already gone) reads the link again and shows no error.
- **Reads:** one `GET` when the dialog opens, none before, `gcTime: 0`, so opening it again reads again. A failed read shows the error with **Try again**. `POST` and `DELETE` send the clinic the dialog was opened in. The `POST` has no idempotency key: the contract does not take one, and it answers the active link anyway.
- **Files:** `prescriptions/api/share-link.ts`, `prescriptions/sharing/ShareLinkDialog.tsx` (+ spec), `SendPrescription.tsx` (the button; it now takes the branch's time zone), `PrescriptionSection.tsx`, and the message catalogues.

Verified (2026-12-18): the 11 new specs failed first (no **Share link**); 187 Vitest files, 2878 specs pass (New York), and the Manila pass (92 files, 1243 specs); lint, format check, typecheck, `i18n:extract` and `build` pass. `size` still fails: startup JavaScript 267.9 kB gzip (267.0 before). In Chromium against the local dev API and server, as `nurse@sunrise.test`, with the real `GET` and the `POST` and `DELETE` answered in the browser (so the seed's links did not change): Angela Reyes's `RX-000003` had no link; **Create and copy link** put an `/rx/…` link on the clipboard and said "Link copied."; the expiry showed in the clinic's zone; the link was never in the page title or the address; Revoke asked, then offered a new link; axe found nothing in the dialog; no CSP violation. At 360 px the dialog title breaks "RX-000003" after its hyphen (dialog titles are plain strings in the design system).

Not verified: a real link created and revoked (M26 does it in a clinic it creates), the share sheet on a real phone, Firefox, WebKit and screen readers.

### 10.21 The public page (2026-12-18)

Built as planned (PS-8 to PS-12, Q65, Q66, the tests of M24), with these differences:

- **The API client skips the session on public routes.** For `/api/v1/public/*` it sends no `Authorization` and no `X-Expected-Tenant-Id`, even when a staff person is signed in. The plan only said "no tenant header". A staff token has no business on a page anyone can open.
- **A `400` reads as "not valid" too.** The contract lists only `404` and `429`. Should the API ever refuse a malformed token with `400`, the page shows the same one message, with no **Try again**, so no refusal reads differently (not verified against the API). `429` shows "Too many tries. Wait a minute and try again." Anything else shows the usual error with **Try again**.
- **No `use-private-page-meta.ts`.** The page renders `<meta name="referrer" content="no-referrer">` and `<meta name="robots" content="noindex">` itself. React 19 puts them in `<head>` while the page is shown and removes them after. The tab title is "Prescription", never the token.
- **The page:** "Prescription {number}" (the number never breaks at its hyphen), a green "Verified: issued by {clinic} on {date}" banner with a shield icon (the `success` colours that already pass contrast), "This link works until {expiry}." (the date and time never split), **Download PDF** (`{number}.pdf`, fetched on press) and **Print**. Only the sheet prints.
- **The expiry (Q66):** a new helper, `formatMomentWithZone` in `src/lib/datetime`, writes "Jan 6, 2027, 10:15 AM GMT+8" in the device's zone (`deviceTimeZone()`). UTC is written "GMT". This is the only use of the device's zone.
- **On a phone the sheet scrolls sideways** inside its box, as on the staff print page. **Download PDF** is the better way to read it there.
- **nginx:** `location /rx/` sends `Referrer-Policy: no-referrer` and `X-Robots-Tag: noindex`. It repeats the other security headers instead of including `security-headers.conf`, because that file sends a different `Referrer-Policy`, and nginx would send both. `scripts/docker-files.spec.ts` checks it. `docs/deployment.md` now asks the same of CloudFront.
- **Files:** `src/routes/rx.$token.tsx`, `src/features/prescription-public/` (`api/shared-prescription.ts`, `SharedPrescriptionPage.tsx` + spec), `src/api/client.ts`, `src/lib/datetime/index.ts`, `docker/nginx/default.conf.template`, `AGENTS.md` (PS-11), `docs/deployment.md`, the message catalogues and `routeTree.gen.ts`.

Verified (2026-12-18): the new specs failed first (no route, no page, headers still sent, no helper, no nginx block); 188 Vitest files, 2893 specs pass (New York), and the Manila pass, now with `src/app` and `src/features/prescription-public` (100 files, 1433 specs); lint, format check, typecheck, `i18n:extract` and `build` pass. The page is its own lazy chunk of 1.9 kB gzip. `size` still fails: startup JavaScript 268.8 kB gzip (267.9 before). In Chromium against a local dev server, signed out, with the API answered in the browser (a made-up prescription): the banner, sheet and expiry show at 1280 and 360 px with no sideways page scroll and no app menus; axe found nothing; no CSP violation; the title is "Prescription"; both meta tags are in `<head>`; the public request had no `Authorization` and no tenant header; print media shows only the sheet.

Not verified: the real public API (M26 opens a real link), the nginx headers over HTTP (only the config is checked), Firefox, WebKit and screen readers.

### 10.22 QR on the printout (2026-12-18)

Built as planned (PS-13, Q67, the tests of M25), with these differences:

- **No separate lazy load.** `qrcode` (1.5.4) is a normal import of `VerificationQr.tsx`, so it arrives with the sheet's lazy chunk (12.2 kB gzip in all). A second lazy load would draw the code after the page had been measured, and a quick **Print** could leave it out.
- **The app draws the SVG itself** from the library's squares (one path), because `dangerouslySetInnerHTML` is not allowed. It is 20 mm with a quiet zone of 2 squares, "Scan to verify" and the host name, at the left of the footer. The link is in the code only, never in the page's text.
- **It is never drawn on a draft or a specimen**, even if the answer had a link, or for an address that is not a URL.
- **Beside the QR the PRC and PTR numbers are on their own lines**, so neither splits from its label. Without a QR the footer is as before.
- **The footer is taller, so a little less fits.** On half letter and A5, 7 of the test medicines took one page without the QR and take two with it. 1, 4 and 6 still take one page on all four papers.
- **The e2e print spec** now answers its made-up documents with a link, and waits for the QR before counting pages.
- **Files:** `prescriptions/print/VerificationQr.tsx` (+ spec), `SheetPage.tsx`, `tests/e2e/prescription-print.spec.ts`, its fixture, `package.json`, the message catalogues.

Verified (2026-12-18): the new specs failed first (no QR; numbers able to split); 189 Vitest files, 2899 specs pass (New York), and the Manila pass (101 files, 1439 specs); lint, format check, typecheck, `i18n:extract` and `build` pass. `size` still fails: startup JavaScript 268.9 kB gzip (268.8 before). In Chromium against a local dev server, through the public page with the API answered in the browser: 1, 4 and 6 medicines printed to PDF on one page on half letter, A5, letter and A4; a separate decoder read the on-screen QR back to the exact link; axe found nothing; no CSP violation.

Not verified: the changed e2e print spec (no API was running), a scan of a real paper printout with a phone, Firefox, WebKit and screen readers.

### M26: End-to-end (2026-12-18)

`tests/e2e/prescription-sharing.spec.ts`, built as planned, with these differences:

- **It found a bug in 10.21.** nginx did not send `no-referrer` or `noindex` for `/rx/`. `try_files $uri /index.html` redirects internally to `location = /index.html`, which answers with its own headers. The block is now `try_files /index.html =404;`. The config spec had required the wrong line; it now requires the right one. So the "nginx" lines of the 10.21 record were not true until this fix.
- **The `/rx/` headers test** (plan step 3) is in the same spec and runs only when `E2E_NGINX_ORIGIN` names a running `web-prod` image.
- **The new clinic's setup goes through the API** (PRC number, hand signature, consultation, prescription, signing). Email, share link, revoke, public page and QR go through the screens. The fixture's patients now have an email address.
- **Signed by hand:** the clinic's template leaves a line, so no signature is stored.
- `prescriptions.spec.ts` (M20) now matches its toast texts exactly: the screen-reader announcement repeats a toast's words, and one run matched both.

Verified (2026-12-18), Chromium, against the real API on a throwaway database, freshly migrated and seeded, with `MAIL_TRANSPORT=file`: the sharing spec 6 of 6 (with the nginx image), `prescription-print.spec.ts` 4 of 4 (the first run since 10.22), `prescriptions.spec.ts` 8 of 8; 189 Vitest files, 2899 specs; lint, format check and typecheck.

Not verified: the share sheet on a real phone, a scan of a real printout, a real mail server, Firefox, WebKit and screen readers. The other e2e specs were not run. The API had the backend's uncommitted reports work (Phase 6) in its build for the last runs.
