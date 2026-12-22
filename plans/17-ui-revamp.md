# Phase 17: UI revamp

Status: **approved** 2026-12-21 with the recommended answers to Q1 to Q12 (§7). **P1 to P5 built** (2026-12-22, see "As Built" at the end). The visual and assistive-technology items of §8 were not run (see P5). The phase is numbered 17 because 14 to 16 were already taken; it is meant to run before launch, ahead of Phases 14 to 16.

Date: 2026-12-21.

## Goal and limits

The goal is a UI that feels alive, welcoming and easy to use, and still calm and professional. It also fixes the spacing and alignment problems found across the app.

The limits:

- No change to what the app does. API calls, routes, permissions, business logic and data shapes stay as they are.
- The green, neutral and coral palette stays.
- Changes go through tokens and shared components, not per-page overrides.
- No new dependency unless it is justified with its bundle cost. This plan adds none.

Scope:

- The 10 sidebar pages: Home, Appointments, Consultations, Patients, Practitioners, My schedule, Staff, Reports, Audit log and Clinic.
- My account (the "My Profile" page; its route is `/account`).
- The auth pages.
- The app shell and all shared UI.

The platform admin pages (`/admin/*`) and the TV display are out of scope. They pick up the token and shared-component changes for free.

How the audit was done:

- I read the token source, the global CSS, every shared component and pattern, and the page roots.
- I screenshotted 34 screens at 1280, 820 and 390 px wide. They ran against a throwaway database seeded with the dev data, signed in as owner, doctor and reception.
- The counts below come from `grep` over `src/`.

---

## 1. Audit findings

### 1.1 Stack and where things live

| Item | Today |
| --- | --- |
| Framework | React 19, TanStack Router (file routes, code split per route), TanStack Query |
| Styling | Tailwind CSS v4. No CSS-in-JS: the CSP has no `'unsafe-inline'` |
| Tokens | `src/design-system/tokens/tokens.json` is the source. `npm run tokens:build` writes `tokens.css` (the Tailwind `@theme`) and `tokens.ts` |
| Contrast checks | `src/design-system/tokens/pairings.ts` lists every allowed colour pair. `tokens.contrast.spec.ts` checks them |
| Components | `src/design-system/components/` (22 files, shadcn style on Radix) |
| Patterns | `src/design-system/patterns/` (app shell, page header, avatar, detail row, permissions, forms, clinic switcher, user menu) |
| Icons | `lucide-react`, the only icon set in use |
| Font | Inter, self-hosted subset, weights 400 to 700 |
| Text | Lingui. No hard-coded text in JSX |
| Style guide | Storybook 10, with axe over every story |
| Budget | Startup JavaScript 170 kB gzip; now 165.8 kB, so 4.2 kB is left. The English catalogue loads at startup, so new text costs budget |

### 1.2 The palette as defined in code (kept as is)

From `tokens.json`:

| Ramp | 50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 | 950 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| green | `#F0FAF3` | `#DCF3E3` | `#BCE8CA` | `#8FD9A8` | `#5EC385` | `#38A865` | `#25884F` | `#1D6E41` | `#175836` | `#12452B` | `#0A2A1A` |
| coral | `#FFF4F1` | `#FFE4DD` | `#FFC7B8` | `#FFA28C` | `#FA7F62` | `#EE6142` | `#D0482B` | `#A93A22` | `#86301E` | `#6A2919` | – |

Neutral: 0 `#FFFFFF`, 25 `#F9FAF7`, 50 `#F2F4F0`, 100 `#E5E9E4`, 200 `#CED5CF`, 300 `#AFB9B2`, 400 `#87938B`, 500 `#68746C`, 600 `#515C55`, 700 `#3D4741`, 800 `#2A322E`, 900 `#1B211E`.

Status colours:

| Name | Text | Background | Border |
| --- | --- | --- | --- |
| success | green-700 `#1D6E41` | `#E8F6EC` | green-700 |
| warning | `#7A4A00` | `#FFF4D6` | `#B07400` |
| danger | `#B3261E` (hover `#8E1E18`) | `#FDEDEB` | `#B3261E` |
| info | `#1F5FA6` | `#EAF2FC` | `#1F5FA6` |

Semantic roles (used as Tailwind classes such as `bg-page`, `text-ink-muted`):

- Surfaces: `page` neutral-25, `surface` white, `subtle` neutral-50, `selected` green-100, `hover` green-50.
- Text: `ink` neutral-900, `ink-secondary` neutral-700, `ink-muted` neutral-600, `link` green-700.
- Action: `primary` green-700, `primary-hover` green-800, `primary-pressed` green-900, `focus` green-700.
- Lines: `border-control` neutral-500, `divider` neutral-200.
- Brand: `brand-light` green-300 with green-950 text, `brand-accent` coral-400 with neutral-900 text.
- Disabled: `disabled-bg` neutral-100, `disabled-ink` neutral-500.

Coral is already the accent. Plan 02 Q7 says it never means "error".

### 1.3 Other foundations

- **Type:** display 40 px, h1 32, h2 26, h3 22, body-lg 20, body 18, label 18 semibold, small 16. Body text is 18 px on purpose (older staff, tablets).
- **Spacing:** no tokens. Tailwind's default 4 px step is used. Plan 02 §5 lists an allowed scale (0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80 px), but nothing enforces it.
- **Radius:** sm 6 px, md 10 px, lg 16 px, full.
- **Shadow:** `shadow-1` to `shadow-3`.
- **Sizes:** controls 44, 48 and 56 px; `size-target` 44 px.
- **Breakpoints (em):** sm 40em (640 px), md 48em (768), lg 64em (1024), xl 80em (1280).
- **Motion:** `tokens.json` has 150 ms and 200 ms, but only the 150 ms default transition is emitted. A global rule turns motion off under `prefers-reduced-motion`.
- **Dark mode:** does not exist. Plan 02 §3.5 left it out of scope. Only the TV display has dark colours.
- **Focus ring:** 3 px green outline, 2 px offset, white inner ring. Good, keep it.

### 1.4 Spacing and alignment problems

The root causes come first, because most of the per-screen problems follow from them.

| # | Root cause | Where | Effect |
| --- | --- | --- | --- |
| R1 | **The width limits do nothing.** The tokens are `--container-content-max` and `--container-reading-max`, so Tailwind makes `max-w-content-max` and `max-w-reading-max`. The code uses `max-w-content` (app shell) and `max-w-reading` (34 page files). Neither class exists; the built CSS has no match | `app-shell.tsx`, 34 page roots | Every page is as wide as the window. Cards, forms and detail lists stretch to 1,000 px or more |
| R2 | **`PageHeader` is unused.** It exists but no feature renders it; about 51 files write their own `<h1>` and action row | all pages | The main action sits right of the title on Patients and Practitioners, below it on Appointments, and stacked on the records |
| R3 | **Cards are hand-written.** 39 copies of `rounded-lg border border-divider bg-surface …`. Padding is `p-4` ×11, `p-5` ×7, `p-6` ×26 and `p-8` ×1; some have `shadow-1`, some do not. `card.tsx` exists and is mostly unused | most pages | Cards on the same page have different insides and edges |
| R4 | **Links styled as buttons are underlined.** `index.css` underlines every `a`. `Button asChild` and `AppButtonLink` render an `a` | "Book an appointment", "Register a patient", "Edit", "Book a visit" | Two buttons side by side look different (one underlined, one not) |
| R5 | **No filter toolbar pattern.** Filters are stacked `Field`s. A hint or result count under one field pushes its neighbour's label down when the row uses `items-end` | Appointments, Staff, Consultations, Practitioners, Audit log | Misaligned labels; a long vertical run of controls before the content |
| R6 | **No column rules in tables.** Dates, times and emails wrap; headers wrap to two or three lines | Staff, Appointments day, Patients | "Dec 21, / 2026", "9:00 AM – 9:30 / AM", "Service and / purpose" |
| R7 | **Pagination layout.** "Per page" wraps beside its select; Previous and Next float centred with uneven gaps; disabled buttons look grey and dead | every list | A ragged footer on every list |
| R8 | **Two label columns.** `DetailRow` uses `sm:w-48`; `AccountPage` has its own row with `sm:w-40` | Account vs Clinic, Patient, Practitioner | Label columns do not line up between pages |
| R9 | **Mixed page rhythm.** Page roots use `gap-4`, `gap-6` or `gap-8`. Half steps (`mt-0.5`, `gap-1.5`) and odd steps (`py-10`, `p-5`, `px-5`, `gap-10`) appear 40 times | everywhere | Sections sit at different distances on each page |
| R10 | **The dialog body and footer scroll together.** | `dialog.tsx` | On a short screen the Save and Cancel buttons are off-screen |
| R11 | **The top bar wraps.** The user menu puts its chevron on a second line; at 390 px the bar is two rows, about 106 px tall | `user-menu.tsx`, `app-shell.tsx` | Less room for content on phones; it looks broken |
| R12 | **Tabs wrap on phones.** | `tabs.tsx` (Reports, Clinic) | "Patients" and "Services" drop to a second line |
| R13 | **The phone tab bar is cut off.** With 5 tabs at 360 px, "More" is clipped for the owner | `app-shell.tsx` | The last tab is hard to read and tap |

Per screen:

| Screen | File | What is wrong | Root cause |
| --- | --- | --- | --- |
| App shell | `design-system/patterns/app-shell.tsx` | The sidebar has no brand row, so its top does not line up with the top bar. Items are one flat list with no groups | R1, R11, R13 |
| Home | `features/home/HomePage.tsx` | Says "Welcome, Dr." (takes the first word of "Dr. Olivia Owner"). Three tiles show "–" with a note that numbers appear "once appointments are being booked", although there are appointments. "Getting started" (clinic details, branches, invite team) shows to doctors and reception too | Static page; a name bug |
| Appointments, day | `features/appointments/day/DayViewPage.tsx`, `DayPickerBar.tsx`, `DayList.tsx` | Actions sit under the title. Branch, date, Prev/Today/Next, "Go to a day" and Practitioner are stacked, a long run before the table. The "Service and purpose" header wraps to 3 lines. A large Cancel button fills the Actions column | R2, R5, R6 |
| Appointments, week | `features/appointments/week/WeekDays.tsx` | Four day cards per row at 1280 px, so Friday to Sunday drop to a second row with uneven heights. "AM" and "Today" wrap alone | R6, no grid rule |
| New appointment | `features/appointments/form/` | Long single column inside an unbounded page | R1 |
| Patients | `features/patients/list/PatientsPage.tsx` | The search label wraps on phones. The count sits under the search, then "Show archived" | R5, R7 |
| Patient record | `features/patients/record/PatientPage.tsx`, `PatientActions.tsx` | The number with Copy, then Edit/Archive, then a separate "Book a visit" row in a tinted box. Cards are full width | R1, R2, R4 |
| Register patient | `features/patients/form/` | The form card is about 615 px wide, unlike other forms. A long vertical radio list | R1, R3 |
| Consultations | `features/consultations/list/` | An intro line above the filter. The doctor's practitioner select is 736 px wide; other selects are 320 px | R5, R7 |
| Practitioners | `features/practitioners/list/PractitionersPage.tsx` | One narrow filter alone on its row | R5, R7 |
| My schedule | `features/practitioners/record/PractitionerPage.tsx` | Back link, title, detail list, a lone "Prescription settings" button, then a full-width weekly schedule card | R1, R2, R3 |
| Staff | `features/staff/members/StaffListPage.tsx` | The search and Status select are misaligned. "Job title" wraps; "Joined" dates wrap; an email breaks at its hyphen | R5, R6 |
| Reports | `features/reports/ReportsPage.tsx`, `ReportFilters.tsx` | Tabs wrap on phones; the filter row stacks | R5, R12 |
| Audit log | `features/audit/AuditLogPage.tsx` | From and To stack, each with big Month, Day and Year parts | R5 |
| Clinic | `features/clinic/profile/ClinicProfilePage.tsx`, `ClinicTabs.tsx` | Full-width cards. "On" floats far right of the switch label. Tabs wrap on phones | R1, R3, R12 |
| My account | `features/account/AccountPage.tsx` | Full-width inputs and cards. Centred with `mx-auto` while other pages are left-aligned. Its own label column | R1, R8 |
| Login and auth | `features/auth/AuthPage.tsx`, `auth-pages.tsx`, `text-fields.tsx` | Plain centred card. "Show password" is a full button below the field | – |
| Not found, route error | `app/` global pages | Bare text at the top left, no shell, no help | – |
| Dialogs | `design-system/components/dialog.tsx` | The title and Close button are not on one line. The footer scrolls away | R10 |

### 1.5 Duplicated or inconsistent components

- **Cards:** 39 hand-written cards next to an unused `Card` (R3).
- **Page headers:** about 51 hand-written headers next to an unused `PageHeader` (R2).
- **Status pills:** `StatusPill` has 5 tones, but 7 separate files map statuses to tones:
  - appointments `StatusLabel.tsx`;
  - consultations `StatusLabel.tsx`;
  - `MemberStatusPill`, `InvitationStatusPill` and `BranchStatusPill`;
  - `ClinicStatusPill` and `UserStatusPill` (admin).

  The mapping is consistent today, but nothing keeps it so. (Audit of 2026-12-21. P4 replaced these files with `RecordStatus`, §2.2.)
- **Detail rows:** `DetailRow` and a private copy in `AccountPage` with a different width (R8).
- **Button links:** `AppButtonLink` and `Button asChild` both exist, and both underline (R4).
- **Empty and loading states:** `EmptyState` always shows the same inbox icon. `LoadingState` shows a spinner, then a skeleton after 1 s. Most pages show the spinner only.
- **Avatar:** always `bg-brand-light`, so every person looks the same.
- **Out-of-shell pages:** Not found, misconfigured and route error each use their own `mx-auto px-4 py-10` box.
- **Not wired:** `inactivity-warning.tsx` exists but no page uses it. That is a Phase 3 gap, not part of this revamp.

---

## 2. Design system spec

Everything below is written as `tokens.json` entries plus the class or CSS variable it generates. The token build stays the same; P1 only adds entries.

### 2.1 Colour

**Keep every existing colour.** Add one cool accent ramp, teal. It gives avatars, illustrations and the Home banner a second hue next to coral. It is **never used for a primary action**; primary actions stay green-700.

New ramp in `tokens.json` under `color.teal`:

| Step | Hex | Use |
| --- | --- | --- |
| 50 | `#F0F8F9` | Tinted section background |
| 100 | `#E3F3F5` | Avatar and badge background |
| 200 | `#C3E5EA` | Illustration fill |
| 300 | `#94CFD8` | Illustration fill |
| 400 | `#5FB2BF` | Decoration only (2.44:1 on white, never text or a needed boundary) |
| 500 | `#3E8E9C` | Illustration line |
| 600 | `#2A7583` | Icons on white (5.29:1) |
| 700 | `#1B5E6B` | Text on teal tints |
| 800 | `#134650` | Text on teal-100 (9.11:1) |
| 900 | `#0E3840` | Avatar initials |

New semantic roles (`tokens.json` `semantic.color.*`, generated as `--color-<name>`, used as `bg-<name>` / `text-<name>`):

| Token | Value | Class |
| --- | --- | --- |
| `accent-cool` | teal-100 | `bg-accent-cool` |
| `on-accent-cool` | teal-900 | `text-on-accent-cool` |
| `accent-warm` | coral-100 | `bg-accent-warm` |
| `on-accent-warm` | coral-900 | `text-on-accent-warm` |
| `accent-green` | green-100 | `bg-accent-green` |
| `on-accent-green` | green-900 | `text-on-accent-green` |
| `surface-tint-green` | green-50 | `bg-surface-tint-green` (Home banner, selected cards) |
| `surface-tint-cool` | teal-50 | `bg-surface-tint-cool` (info sections, "up next") |
| `surface-tint-warm` | coral-50 | `bg-surface-tint-warm` (friendly notes; never errors) |

Contrast for every new pairing (WCAG relative luminance, computed from the hex values). Each pairing becomes a line in `pairings.ts`, so `tokens.contrast.spec.ts` checks it:

| Text | Background | Ratio | Passes |
| --- | --- | --- | --- |
| teal-900 `#0E3840` | teal-100 `#E3F3F5` | 11.10:1 | AAA |
| teal-900 `#0E3840` | teal-200 `#C3E5EA` | 9.48:1 | AAA |
| teal-800 `#134650` | teal-100 `#E3F3F5` | 9.11:1 | AAA |
| teal-700 `#1B5E6B` | white | 7.34:1 | AAA |
| teal-700 `#1B5E6B` | teal-50 `#F0F8F9` | 6.82:1 | AA (AAA large) |
| teal-600 `#2A7583` | white | 5.29:1 | AA; icons only |
| coral-900 `#6A2919` | coral-100 `#FFE4DD` | 8.95:1 | AAA |
| coral-900 `#6A2919` | coral-50 `#FFF4F1` | 10.01:1 | AAA |
| green-900 `#12452B` | green-100 `#DCF3E3` | 9.40:1 | AAA |
| green-700 `#1D6E41` | green-50 `#F0FAF3` | 5.86:1 | AA |
| ink `#1B211E` | green-50 / teal-50 / coral-50 | above 15:1 | AAA |

Existing pairings that the revamp leans on (unchanged, for reference):

| Text | Background | Ratio |
| --- | --- | --- |
| ink `#1B211E` | page `#F9FAF7` | 15.63:1 |
| ink-secondary `#3D4741` | page | 9.21:1 |
| ink-muted `#515C55` | white | 6.97:1 |
| ink-muted `#515C55` | subtle `#F2F4F0` | 6.30:1 |
| white | primary `#1D6E41` | 6.25:1 |
| primary `#1D6E41` | selected `#DCF3E3` | 5.35:1 |
| ink `#1B211E` | brand-accent `#FA7F62` | 6.45:1 |
| info `#1F5FA6` | info-bg | 5.73:1 |
| warning `#7A4A00` | warning-bg | 6.83:1 |
| danger `#B3261E` | danger-bg | 5.76:1 |
| success `#1D6E41` | success-bg | 5.60:1 |

Rules:

- Body text stays at 7:1 or more (AAA), as plan 02 requires. `ink-muted` (6.97:1) is for secondary lines only, never for body paragraphs.
- Teal-400 and lighter never carry text or a boundary someone needs to see.
- Coral never means error, and teal never means info. Status colours stay status-only.

### 2.2 One status map

A single file, `src/design-system/patterns/status-tones.ts` (`STATUS_TONES`), holds every record status the app shows, typed against the API's status union, so a new status fails the build until it is mapped. Since P4 one component shows them all: `RecordStatus` (`src/design-system/patterns/record-status.tsx`) takes a `kind` and a `status` and draws the word, the icon below and the tone. It replaced the 7 pill files. A status of a kind that has no icon in the table shows its tone's icon.

| Kind | Status | Tone | Icon |
| --- | --- | --- | --- |
| appointment | scheduled | info | clock |
| appointment | checked_in | success | check |
| appointment | completed | neutral | check-check |
| appointment | cancelled | danger | x |
| appointment | no_show | warning | alert-triangle |
| consultation | draft | info | pencil |
| consultation | finalized | success | lock |
| consultation | voided | neutral | ban |
| member | active / suspended / removed / invited | success / warning / neutral / info | – |
| invitation | pending / accepted / revoked / expired | info / success / neutral / warning | – |
| branch | active / inactive | success / neutral | – |
| practitioner | active / inactive | success / neutral | – |
| service | active / inactive | success / neutral | – |
| clinic | active / suspended / deactivated | success / warning / neutral | – |
| user | pending / active / deactivated | info / success / neutral | – |

Rule: a status always shows its word and its icon. Colour is never the only signal. The words live in `RecordStatus` and keep what each screen said before (a consultation draft is still "In progress"). Tags that are not a record's status (Walk-in, Primary, Sample data, an allergy's state) stay plain `StatusPill`s.

### 2.3 Spacing

The base is 4 px and the rhythm is 8 px. Tailwind's own scale already gives these steps; the rule is about which steps are allowed.

| Step | px | Tailwind | Use |
| --- | --- | --- | --- |
| 1 | 4 | `gap-1`, `p-1` | Icon to its text; label to hint |
| 2 | 8 | `gap-2` | Inside a control group; pill padding |
| 3 | 12 | `gap-3` | Between buttons side by side (the 12 px minimum between targets) |
| 4 | 16 | `gap-4`, `p-4` | Card padding on phones; between related rows |
| 6 | 24 | `gap-6`, `p-6` | Card padding from tablet up; between form fields; between cards |
| 8 | 32 | `gap-8` | Between page sections; page padding from tablet up |
| 12 | 48 | `py-12` | Empty-state padding |
| 16 | 64 | – | Auth brand panel padding |

Named layout tokens, in `tokens.json` under `layout` and emitted as `--spacing-*`, so components use them by name. A token holds one value; the wider step from `md` is its own token:

| Token | Value | Class |
| --- | --- | --- |
| `page-x`, `page-x-wide` | 16 px, 32 px | `px-page-x md:px-page-x-wide` |
| `page-y`, `page-y-wide` | 24 px, 32 px | `py-page-y md:py-page-y-wide` |
| `section` | 32 px | `gap-section` |
| `card`, `card-wide` | 16 px, 24 px | `p-card md:p-card-wide` |
| `field` | 24 px | `gap-field` |

Banned in class strings: the off-rhythm steps `5`, `7`, `9`, `10`, `11` (padding, margin, gap, space), half steps (`0.5`, `1.5` ...) in padding and gaps, and arbitrary values (`p-[13px]`). Half-step margins stay allowed: they nudge an icon onto the first line of text or overlap a tab's border. An ESLint `no-restricted-syntax` rule checks string and template literals (`eslint.config.js`, specced in `scripts/eslint-rules.spec.ts`). Printed documents (`src/features/prescriptions/print/`) and the TV display (`src/design-system/tv/`) are exempt. Two alignment offsets keep a commented exemption: the ₱ sign in `MoneyField` and the hint under the login page's checkbox.

### 2.4 Layout

Fix R1 first: rename the container tokens so the classes the code already uses start working.

| Token today | Token after | Class | Width |
| --- | --- | --- | --- |
| `--container-content-max` | `--container-content` | `max-w-content` | 80rem (1280 px) |
| `--container-reading-max` | `--container-reading` | `max-w-reading` | 45rem (720 px) |
| – | `--container-form` | `max-w-form` | 40rem (640 px) |

Note: this changed how every page using `max-w-reading` looks in one step: those pages became 720 px wide. Every page that uses it is a record, a form or a message (no list used `max-w-reading`), so all keep `reading`. P1 looked at a sample in the browser at 1280 and 390 px: My account, the patient and practitioner records, the register-patient, book-appointment and add-practitioner forms, Clinic, Audit log, Reports and Not found. The other pages and the 820 px width were not looked at.

Page layout rules:

- Every page is `PageLayout` → `PageHeader` → sections. `PageLayout` sets the width (`reading` or `content`), the padding and the `section-gap`.
- The page is left-aligned in the main column. No page centres itself (`AccountPage` loses its `mx-auto`).
- **Lists** (patients, staff, appointments) use `content` width. **Records and forms** use `reading` width.
- **Forms:** one column. Field width follows the content: names and addresses are full form width; short values (dates, PhilHealth number, amounts) use `w-auto` with a `max-w-xs`. A fixed footer row holds the primary action on the left and Cancel beside it.
- **Tables:** a header row of `text-small font-semibold text-ink-secondary`. Dates, times, numbers, phone numbers and status pills never wrap (`whitespace-nowrap` on the cell type, not the page). Emails break only at `@` and `.`. Long text gets the remaining width. Row actions are one "Open" link plus a "More" menu, not a row of large buttons.
- **Cards:** always `Card`. One border, `radius-lg`, `card-pad`, no shadow on the page. `shadow-1` only for something that floats (sticky footer, popover). A card's title is `CardHeader` with an optional action on the right.
- **Detail lists:** always `DetailRow`, one label width (`12rem` from `sm`).
- **Filters:** always `FilterBar` (new): a wrapping row of fields aligned on their tops, with help and counts placed under the whole bar, never under one field.

Breakpoints stay in em. Tablet comes first, because clinics use tablets at the front desk:

| Range | Layout |
| --- | --- |
| below 48em (phone) | Top bar, bottom tab bar, single column, tables become cards |
| 48em to 64em (tablet portrait) | Sidebar collapsed by default, tables stay tables, two-column record pages stack |
| 64em to 80em (tablet landscape, laptop) | Sidebar open by default, can be collapsed |
| 80em and up (desktop) | Sidebar open, content capped at 1280 px |

Today the tablet range shows a "Menu" button that opens a sheet. The plan replaces it with the collapsible sidebar (§2.8).

### 2.5 Type

Keep Inter and the current scale. It reads well, and 18 px body text is a deliberate choice for this audience.

| Token | Size / line height / weight | Class | Use |
| --- | --- | --- | --- |
| display | 40 / 48 / 700 | `text-display` | Home greeting only |
| h1 | 32 / 40 / 700 | `text-h1` | Page title (one per page) |
| h2 | 26 / 34 / 700 | `text-h2` | Section title |
| h3 | 22 / 30 / 700 | `text-h3` | Card title |
| body-lg | 20 / 30 / 400 | `text-body-lg` | Lead line under a page title |
| body | 18 / 27 / 400 | `text-body` | Everything else |
| label | 18 / 25 / 600 | `text-label` | Field labels, table headers on desktop |
| small | 16 / 24 / 400 | `text-small` | Hints, meta lines, table headers on phones |

Two additions:

- `.num` (in `src/index.css`): `font-variant-numeric: tabular-nums` and `white-space: nowrap`, so columns of numbers line up and "9:30 AM" never breaks. Components start using it in P2.
- `text-wrap: balance` on h1 to h3, so a title never leaves one word alone on its last line.

### 2.6 Motion

All durations are emitted from `tokens.json` as plain CSS variables (use `duration-(--duration-base)`); the easing is a Tailwind theme value (`ease-standard`) and also the default transition timing:

| Token | Value | CSS variable | Use |
| --- | --- | --- | --- |
| `duration-fast` | 150 ms | `--duration-fast` | Hover, press, focus |
| `duration-base` | 200 ms | `--duration-base` | Menus, tabs, sidebar collapse |
| `duration-slow` | 250 ms | `--duration-slow` | Dialog and sheet entry |
| `ease-standard` | `cubic-bezier(0.2, 0, 0, 1)` | `--ease-standard` | All of the above |

Micro-interactions (all CSS, no library):

- Buttons: background change on hover; a 1 px press-down on active.
- Cards that are links: border to `primary` and `shadow-1` on hover.
- Sidebar item: the active bar slides in (transform, 200 ms).
- Skeletons: a slow pulse (`animate-pulse`). Under reduced motion it is a still grey block.
- Toasts and dialogs: fade and rise 8 px.

The existing global `prefers-reduced-motion` rule turns all of these off. Nothing moves on its own except the skeleton pulse, and that stops under reduced motion.

### 2.7 Shape, avatars and icons

- Radius stays: controls `md`, cards and dialogs `lg`, pills and avatars `full`.
- **Avatars:** initials on one of three tints, picked by a stable hash of the person's id (not their name, so it does not change when they rename): `accent-green`, `accent-cool` or `accent-warm`. Every pair is above 8.9:1. The tint is decoration; the name is always written next to it. Sizes: 32, 40 and 56 px.
- **Icons:** lucide only, 20 px in text and 24 px in navigation, stroke 2. Every icon sits next to a visible word. Decorative icons get `aria-hidden`.

### 2.8 Navigation

**Sidebar** (`app-shell.tsx`):

- A brand row at the top, the same height as the top bar, so the two line up.
- Three groups with small headings: **Clinical** (Appointments, Consultations, Patients, My schedule), **Management** (Practitioners, Staff, Clinic), **Insights** (Reports, Audit log). Home sits above the groups.
- The active item keeps the 4 px left bar, `bg-selected` and bold text, plus `aria-current="page"`. The bar slides in.
- Role-aware as today: items come from `GET /me` permissions. An empty group is hidden with its heading.
- Collapse (Q2, decided): a **narrow mode with icon and label** (128 px wide, the label under the icon at `text-small`, never wrapped), not icon only. It is toggled by a "Collapse menu" / "Expand menu" button with visible text. The choice is kept in `src/lib/preferences.ts` (`sidebarCollapsed`). With no choice made, tablets start narrow and desktops open.
- The side bar stays in place while the page scrolls (`sticky`, full height).
- Tablets use the same side bar, so the tablet "Menu" sheet is gone.

**Top bar:**

- One row at every width, 56 px. Clinic switcher on the left; user menu on the right.
- User menu: avatar + name + chevron on one line; a long name is cut with an ellipsis. On phones, avatar + chevron only: the name is still read out, and it heads the open menu.
- The menu holds My account, Switch clinic (if more than one), and Sign out.

**Phone tab bar:** at most four tabs: with more than four permitted items, the first three in group order plus "More". The tabs share the width equally. Labels use `text-small` and never wrap; all four fit at 320 px.

---

## 3. Component inventory

| Component | File | Today | Planned change | Flag |
| --- | --- | --- | --- | --- |
| Tokens | `tokens/tokens.json` | Palette, type, radius, shadow, sizes | Add teal, accent roles, tints, layout spacing, motion; rename containers (R1) | – |
| Global CSS | `src/index.css` | Underlines every `a` | Underline only text links (`a:not([data-button])`); add `.num`, heading balance | – |
| Button | `components/button.tsx` | 4 variants, 3 sizes | Mark `asChild` links `data-button`; hover and press motion; a `quiet` variant for row actions | – |
| `AppButtonLink` | `src/lib/app-link.tsx` | Router link styled as a button | Keep one: route `Button asChild` through it | **Merge** |
| Card | `components/card.tsx` | Exists, mostly unused | Becomes the only card; `CardHeader` with action; `interactive` variant | – |
| Hand-written cards | 39 places | Mixed padding and shadow | Replace with `Card` | **Remove** |
| PageHeader | `patterns/page-header.tsx` | Unused | Title, optional lead line, back link, details, primary action right, "More" menu; stacks on phones. Breadcrumbs removed | – |
| `PageLayout` | new, `patterns/page-layout.tsx` | – | Width, padding, section gap | **New** |
| `FilterBar` | new, `patterns/filter-bar.tsx` | – | One row of filters aligned at the top; count and help below | **New** |
| DataTable | `components/data-table.tsx` | Cards below md; `unbroken()` headers | Column `kind` (`text`, `date`, `time`, `number`, `status`, `code` for identifiers) sets wrapping and alignment; `EmailText` breaks an email only after `@` and `.` | – |
| ActionMenu | new, `components/action-menu.tsx` | – | "More" menu of a page or a row; PageHeader uses it | **New** |
| Pagination | `components/pagination.tsx` | Ragged | Left: "Showing 1–20 of 134". Right: Per page, Previous, Next on one line | – |
| StatusPill | `components/badge.tsx` | 5 tones + icon | 5 tones; an `icon` prop; never wraps | – |
| 7 status pill files | features | Each maps its own | One `RecordStatus kind=… status=…` (`patterns/record-status.tsx`) | **Merged** (P4) |
| DetailRow | `patterns/detail-row.tsx` | `sm:w-48` | One width token | – |
| Account's private row | `features/account/AccountPage.tsx` | `sm:w-40` | Use `DetailRow` | **Remove** |
| Avatar | `patterns/avatar.tsx` | One colour, 40 px | Three tints by id hash; three sizes | – |
| EmptyState | `components/state-views.tsx` | Inbox icon | A `topic` icon (calendar, people, chart, document, search, list) in a teal circle, a title, a warm line, one action | – |
| LoadingState | `components/state-views.tsx` | Spinner, skeleton after 1 s | Skeleton shaped like the page (`list`, `record`, `form`) from the start; spinner only inside buttons | – |
| ErrorState | `components/state-views.tsx` | Text + retry | Same, with an illustration and the request id line kept | – |
| Dialog | `components/dialog.tsx` | Whole dialog scrolls | Header and footer fixed, body scrolls; title and Close on one line | – |
| Sheet | `components/sheet.tsx` | Used for tablet menu | Tablet menu goes away; sheet stays for "More" and filters on phones | – |
| Tabs | `components/tabs.tsx` | Wrap on phones | Scroll sideways on phones, never wrap; `LinkTabs` for sections that are pages (Clinic, Staff, Reports) | – |
| PasswordField | `components/text-fields.tsx` | "Show password" button under the field | Toggle inside the field on the right, a text button "Show" / "Hide", 44 px | – |
| Field | `components/field.tsx` | Label, hint, error | Inline check on blur for format errors (email, phone); unchanged rules | – |
| Toast | `components/toast.tsx` | Confirmations only | Motion only | – |
| Tooltip | `components/tooltip.tsx` | Never the only source | No change | – |
| Stepper | `components/stepper.tsx` | – | Spacing tokens only | – |
| App shell | `patterns/app-shell.tsx` | Flat sidebar, tablet sheet | Groups, brand row, collapse, sticky side bar, one-row top bar, tab bar fix | – |
| User menu | `patterns/user-menu.tsx` | Chevron wraps | One line; avatar | – |
| Clinic switcher | `patterns/clinic-switcher.tsx` | – | Fits the 56 px bar | – |
| Out-of-shell pages | `src/app/` not found, misconfigured, route error | Bare text | One `CenteredMessage` layout with illustration and a way back | **Merge** |
| Auth layout | `features/auth/AuthPage.tsx` | Centred card | Split layout with a brand panel (§4) | – |
| InactivityWarning | `components/inactivity-warning.tsx` | Not wired | Out of scope (a Phase 3 gap) | – |

---

## 4. Per-screen plan

Every screen uses `PageLayout` and `PageHeader`. The text below lists only what is special.

### Home

Problems: the "Welcome, Dr." bug, empty "–" tiles, and "Getting started" for every role.

```
┌──────────────────────────────────────────────────────────────┐
│ Good morning, Olivia.                    (tinted green band) │
│ Monday, 21 December · Sunrise Clinic, Main branch            │
└──────────────────────────────────────────────────────────────┘
┌─ Up next ─────────────────────┐ ┌─ Today ──────────────────┐
│ 9:30 AM  Maria Santos         │ │  12 booked               │
│ Dr. Dan Doctor · Check-up     │ │   3 checked in           │
│ [Open appointment]            │ │   1 no-show              │
└───────────────────────────────┘ └──────────────────────────┘
Quick actions
[Book an appointment] [Register a patient] [Find a patient]
Getting started (owner and clinic admin only, until done)
```

- Greeting by clinic time: "Good morning" before 12:00, "Good afternoon" to 18:00, "Good evening" after. The name is the first word that is not a title (Dr., Dra., Mr., Ms.). A "preferred name" field would be better, but that is a data change; see Q5.
- "Up next" and "Today" read today's list from the existing `useDayAppointments` hook (the same `GET /api/v1/appointments` call the day view makes). No new endpoint. It is still a new request on Home; Q4 allows it.
- A doctor's "Up next" is their own next patient. Reception sees the clinic's next arrival.
- Quick actions are permission-driven. One is primary (green); the rest are secondary.
- "Getting started" shows only to roles that can do the steps, each step a link, and only the steps the role may do. Nothing records that a step is done, so it stays on Home.
- "Today" counts the day: booked (all but cancelled), checked in (checked in or seen), no-show.
- Welcoming because: it greets by name and time of day, and the first thing on the screen is the next person to see.

### Appointments (day and week)

Problems: actions under the title, a long stack of filters, wrapping times, a week grid that breaks at 4 columns.

```
Appointments                       [Book an appointment] [More ▾]
┌ FilterBar ──────────────────────────────────────────────────┐
│ Branch [Main ▾]  Practitioner [All ▾]  ‹ Prev  Today  Next ›│
│ Monday, 21 December 2026                 [Day | Week]       │
└─────────────────────────────────────────────────────────────┘
Time      Patient          Practitioner     Service     Status
9:00 AM   Maria Santos     Dr. Dan Doctor   Check-up    ● Scheduled  [Open] [⋯]
```

- Walk-in moves into "More actions" next to Book. Day/Week becomes a two-link switch on the FilterBar.
- "Go to a day" stays the typed `DatePicker` with its calendar button, inside the FilterBar.
- Week: 7 equal columns when the page is at least 72rem wide (a container query); narrower from md, a row that scrolls sideways with today in view; below md a list by day. Time ranges never wrap ("9:00–9:30 AM" when both share AM/PM).
- Row actions: the row's next step as a button (Start consultation for a checked-in patient, or Check in), then a "More" menu with Edit, No-show and Cancel. The time already opens the appointment. Same permissions as today.
- An empty day shows a calendar icon: "No appointments on this day yet." with "Book an appointment" (and "Show all" when filtered).

### Patients and Patient record

```
Patients                                      [Register a patient]
┌ FilterBar ───────────────────────────────────────────────────┐
│ Search by name, number or phone [__________]  ☐ Show archived │
└──────────────────────────────────────────────────────────────┘
134 patients
[table]                     Showing 1–20 of 134   Per page [20▾] ‹ ›
```

Record:

```
← Patients
(MS) Maria Santos                            [Book a visit] [More ▾]
     P-000123 [Copy] · 34 years · Female
┌ Details ───────────┐  ┌ Visits ─────────────────────────┐
│ DetailRow list     │  │ upcoming and past               │
└────────────────────┘  └─────────────────────────────────┘
┌ Clinical summary (full width) ─────────────────────────────┐
```

- "Book a visit" is the one primary action. Edit and Archive go in "More actions". An archived patient's primary action is Restore; without booking, Edit is.
- The clinical summary stays first and full width (allergies before anything else, Q43/Q46). Under it, the details (contact, guardian, notes) beside the visits and consultations from 64em; stacked below.
- The register form's column uses `max-w-form`, the duplicate check beside it. The sex choices sit in a row from `sm` (there is no civil status field).

### Consultations

- One FilterBar: Practitioner (the same `md:w-80` as on Appointments). Status stays the Unsigned / Signed / Voided tabs. A date range waits for date filters on `GET /encounters` (D-37 in `plan.md` §12).
- The intro line becomes the `PageHeader` lead line.
- Empty (unsigned): "No unsigned consultations" with "They appear here once a doctor starts one."

### My schedule

```
← Practitioners  (back link hidden when you open your own page)
(DD) Dr. Dan Doctor                    [Edit schedule] [More ▾]
┌ Weekly schedule ────────────────────────────────────────────┐
│ Mon  9:00 AM – 5:00 PM   Main branch                        │
└─────────────────────────────────────────────────────────────┘
┌ Details ─────────────┐  ┌ Prescription settings ───────────┐
```

- The header's primary action stays Edit profile (Reactivate when inactive); Deactivate goes in "More actions". "Edit weekly schedule" is the schedule card's own action.
- "Prescription settings" becomes a card with its own action, not a lone button. The details and prescription cards stack: two cards side by side do not fit the reading width.
- The page uses `reading` width; times never wrap.

### Practitioners, Staff

- FilterBar fixes the misaligned Status select (Staff) and holds the Branch select (Practitioners). The count moves below the bar.
- Staff columns: name with avatar, role, job title, status, joined. Joined and status never wrap. Email shows under the name in `text-small` and breaks only at `@` and `.`.
- Invitations tab: same table pattern (Invite someone in the header, the Status filter and the count in a FilterBar, the email breaking only at `@` and `.`, dates and status on one line).

### Clinic

- `ClinicTabs` scroll sideways on phones.
- Profile: `reading` width, cards per section (Details, Contact, Reminders, Data export). The reminders switch has its state word right next to the label ("Email patients a reminder the day before On"). Editing the details edits the contact too, so the Contact card steps aside while the form is open.
- Branches and Services: list pattern like Patients (PageHeader, a FilterBar with the count, status and numbers on one line).

### Reports

- Tabs scroll on phones. FilterBar holds the period, the grouping and the branch; a custom range sits on its own line inside it.
- Chart and table keep their current behaviour. The chart keeps its colours; no change to the dataviz rules from 13.2.

### Audit log

- From and To sit on one line as a `DateRangePicker` button ("Dec 1 – 21, 2026") instead of two sets of Month/Day/Year parts. It opens a calendar (the start, then the end) and the typed From and To for keyboard users. The FilterBar holds the dates, the staff member, the actions and Apply.
- Entries list keeps "Load more".

### My account

- `reading` width, left-aligned, `DetailRow` for the summary.
- Inputs use `max-w-form`. Each form (name, email, password) is a `Card` with its own Save.

### Auth pages (login, forgot, reset, verify, invitation, setup, select clinic)

```
┌─────────────────────────┬────────────────────────────────────┐
│  DocTayo logo           │  Sign in                           │
│                         │  Email     [__________________]    │
│  "Care runs smoother    │  Password  [______________] Show   │
│   when the front desk   │  [Sign in]                         │
│   and the doctor see    │  Forgot your password?             │
│   the same day."        │                                    │
│  (green band, teal and  │                                    │
│   coral shapes)         │                                    │
└─────────────────────────┴────────────────────────────────────┘
```

- From 64em: brand panel left (40%), form right. Below 64em: a short brand band above the form.
- The brand panel is `bg-primary` with white text (6.25:1) (Q6). The shapes are inline SVG in tokens' colours, no image files.
- Password show/hide inside the field.
- Inline checks on blur for format (the email on Sign in and Forgot password); the summary above the form appears only when Sign in is pressed, and server errors stay there as today.
- There is no sign-up page: the app has no self-registration. Accounts start from an invitation. See Q3.

### Not found, route error, misconfigured

- Inside the shell when signed in; centred `CenteredMessage` otherwise.
- An illustration, a plain title ("We could not find this page"), one line, and "Go to the home page".
- A failing page is caught where it is (the router's default error component), so the shell around it stays: "We could not load this page" with the reason, the request id and Try again.
- A record that cannot be opened (a patient, a practitioner, a service, an appointment, a consultation) uses `RecordNotFound`: its title, "The link may be wrong, or the record may belong to another clinic." and the way back.

### Dialogs

- Header (title left, "Close" right, same line), scrolling body, fixed footer with the actions.

---

## 5. Phased rollout

Each phase is its own branch and review. Each keeps `npm test`, lint, typecheck, `tokens:check`, `size`, Storybook axe and the Chromium e2e suite green. Specs come first, as the project requires.

### P1: tokens and foundations (built 2026-12-22)

- Add the teal ramp, accent roles, tints, layout spacing and motion tokens. Add pairings and contrast specs.
- Fix R1 (container names). Check all 34 pages at 1280, 820 and 390 px; pick `reading` or `content` per page.
- Fix R4 (button links underlined).
- Add `.num` and heading balance.
- Add the spacing lint rule; move the ~40 off-scale values to the scale.
- Add `status-tones.ts` with specs (mapping unchanged).

R1 is the one visible change. It is a bug fix, so P1 ships it on its own with before-and-after screenshots.

### P2: shared components and the shell (built 2026-12-22)

- `PageLayout`, `PageHeader` (rework), `FilterBar`, `Card`, `DataTable` column kinds, `Pagination`, `Dialog` fixed footer, `Tabs` scrolling, `PasswordField` toggle, `Avatar` tints, `EmptyState` illustrations, `LoadingState` skeletons, `CenteredMessage`.
- Sidebar groups, brand row, collapse; one-row top bar; user menu; phone tab bar.
- Stories for every new state; axe in each spec.
- Built 2026-12-22. `PageLayout`, `FilterBar` and `CenteredMessage` exist but pages adopt them in P3 to P5.

### P3: Home, Appointments, Patients, Consultations, My schedule (built 2026-12-22)

- Move each page onto the P2 components. Remove the hand-written cards and headers there.
- Home: greeting, Up next, Today, quick actions, role-aware Getting started (Q4 and Q5).

### P4: Practitioners, Staff, Clinic, Reports, Audit log, My account (built 2026-12-22)

- Same moves. Merge the status pill files. Remove the Account page's private row.

### P5: auth pages, states, polish (built 2026-12-22)

- Split auth layout and brand panel.
- Every page's empty, loading and error state checked and written in the warm voice.
- Not found and error pages.
- Copy pass (§5.1), then `npm run i18n:extract`.
- Full QA (§8), including Firefox and WebKit.

### 5.1 Microcopy

Warm, short, plain. Say what happened and what to do next. No exclamation marks in errors. Examples:

| Today | After |
| --- | --- |
| "No results" | "No patients match "Santos". Check the spelling or try their number." |
| "These numbers appear here once appointments are being booked" | "Nothing booked for today yet." |
| "Welcome, Dr." | "Good morning, Olivia." |
| "Something went wrong" | "We could not load this page. Try again, or come back in a minute." |

All new text goes through Lingui. The English catalogue loads at startup, so P5 checks the budget.

---

## 6. Effort and files

S = up to 2 days, M = 3 to 5 days, L = 6 to 10 days. One developer.

| Phase | Size | Files touched |
| --- | --- | --- |
| P1 | M | `tokens/tokens.json`, `tokens.css`, `tokens.ts` (generated), `tokens/pairings.ts`, `tokens.contrast.spec.ts`, `src/index.css`, `eslint.config.*`, `patterns/status-tones.ts` (new) + spec, `patterns/app-shell.tsx`, 34 page roots (class rename only), about 20 files with off-scale spacing |
| P2 | L | `components/`: `button`, `card`, `data-table`, `pagination`, `dialog`, `tabs`, `text-fields`, `state-views`, `badge`; `patterns/`: `page-header`, `page-layout` (new), `filter-bar` (new), `avatar`, `app-shell`, `user-menu`, `clinic-switcher`, `detail-row`, `centered-message` (new); their specs and stories; `src/lib/preferences.ts` (sidebar state) |
| P3 | L | `features/home/HomePage.tsx`; `features/appointments/day/*`, `week/*`, `form/*`, `record/*`; `features/patients/list/*`, `record/*`, `form/*`; `features/consultations/list/*`, `record/*`; `features/practitioners/record/*`; their specs |
| P4 | M | `features/practitioners/list/*`; `features/staff/members/*`, `invitations/*`; `features/clinic/*`; `features/reports/*`; `features/audit/*`; `features/account/*`; `features/services/*`; the 7 pill files (merged) |
| P5 | M | `features/auth/*`, `src/app/` global pages, `src/i18n/locales/*.po`, `tests/e2e/*` (selectors only where text changed) |

Total: about 5 to 7 weeks.

Plan and doc updates when work starts: `plan.md` (§0 table, design section, §10 phase, §15 questions), `plans/02-design-system.md` (palette, spacing, layout, navigation, dark mode), and a new ADR for the accent and the sidebar collapse.

---

## 7. Risks and decisions

Some requests in the brief conflict with rules already approved in `plans/02-design-system.md`. The product owner accepted every recommendation below on 2026-12-21.

| # | Question | Decision (2026-12-21) |
| --- | --- | --- |
| Q1 | The brief asks for WCAG 2.1 AA and 40 px targets. The project already targets WCAG 2.2 AA, AAA body text and 44 px targets. | **Keep 2.2 AA, AAA body text and 44 px.** They are stricter, already tested, and the audience includes older staff on tablets. Every ratio in §2 meets them. |
| Q2 | The brief asks for an icon-only collapsed sidebar with tooltips. Plan 02 turned that off: no icon-only buttons, and tooltips never hold the only label. | **Narrow mode with icon and short label under it** (built at 128 px, see As Built P2). It saves most of the width and keeps every item named. Icon-only would need a plan 02 change and an ADR. |
| Q3 | The brief lists a sign-up page. The app has no self-registration; accounts start from an invitation. | **No sign-up page.** Restyle the invitation and setup pages instead. Adding sign-up would be a backend and product change. |
| Q4 | Home's "Up next" and "Today" need appointment data, which is a new request on Home. The brief also says no functional changes. | **Allow it**, through the existing `useDayAppointments` hook and endpoint. No new endpoint and no new data shape. Only roles that can already see appointments get it. Otherwise Home stays static. |
| Q5 | The greeting needs a first name. There is no preferred-name field. | **Skip known titles** (Dr., Dra., Mr., Ms., Mrs.) and use the next word. Add a preferred-name field later as a backend change (§12 of `plan.md`). |
| Q6 | Brand panel colour on auth pages: solid green or a light tint. | **Solid `primary` with white text** (6.25:1) and light shapes. It feels branded and calm. Test it on the cheap tablets clinics use. |
| Q7 | Dark mode does not exist. | **Not in this revamp.** It doubles the contrast work and QA. The semantic tokens leave room for it. Revisit after release. |
| Q8 | R1 makes pages narrower in one release. Users will notice. | **Ship it in P1 on its own**, with screenshots in the release note. It is the approved design; the current width is a bug. |
| Q9 | `docs/` holds copies of backend docs. A plan here may be overwritten or mistaken for a backend doc. | **Moved to `plans/17-ui-revamp.md`** (14 is the patient portal). |
| Q10 | Startup budget: 4.2 kB left. New messages (greetings, empty states) and the illustrations add to it. | **Keep illustrations in lazy page chunks** and the Home greeting short. Check `npm run size` in every phase. If it is tight, lazy-load the catalogue messages for non-startup pages. |
| Q11 | E2E specs select by visible text in places. Copy changes break them. | Update selectors in the same phase as the copy. Prefer roles and labels. |
| Q12 | A new accent hue could drift into "info" or primary use. | Lint the semantic names: `accent-*` classes are banned on `Button`. Pairings spec only lists text and decoration uses. |

No new dependency is planned. Illustrations are inline SVG components (about 0.5 to 1 kB each gzipped, in lazy chunks). Motion is CSS. The sidebar collapse uses existing Radix parts.

---

## 8. QA checklist

Run for every phase on the pages it touches. P5 runs all of it.

**Automated**

- [ ] `npm test` (both time zones), `npm run lint`, `npm run format:check`, `npm run typecheck`.
- [ ] `npm run tokens:check`; `tokens.contrast.spec.ts` covers every new pairing.
- [ ] `npm run size`: startup at or under 170 kB, each lazy chunk under 100 kB.
- [ ] Storybook builds; axe passes on every story.
- [ ] Playwright e2e (Chromium, Firefox, WebKit), no CSP violations, axe on each page.
- [ ] No spacing outside the scale (lint rule).

**Visual**

- [ ] Screenshots of every page at 1280, 1024, 820, 390 and 320 px, before and after.
- [ ] No horizontal scroll at 320 px, except tables marked to scroll.
- [ ] No orphaned "AM", "PM", year, "Today" or unit on its own line.
- [ ] Headers, cards and filter labels line up on each page.
- [ ] Every button looks the same whether it is a `button` or a link.
- [ ] Empty, loading and error states on every list and record.

**Accessibility**

- [ ] Keyboard only: every page, the sidebar collapse, menus, dialogs and date pickers.
- [ ] Focus ring visible on every control, including on tinted surfaces.
- [ ] 200% and 400% zoom: content reflows; nothing hidden.
- [ ] `prefers-reduced-motion`: no animation, skeletons still.
- [ ] Windows high contrast (forced colours): borders and focus still visible.
- [ ] Screen reader pass (NVDA or VoiceOver) on Home, Appointments, Patient record and Login.
- [ ] Status shown by word and icon, never colour alone.
- [ ] Targets 44 px with 12 px between them.

**No behaviour change**

- [ ] The network log for each page has the same requests as before (except Home, per Q4).
- [ ] Menus and actions follow the same permissions per role (owner, doctor, reception, nurse, clinic admin).
- [ ] Routes and URLs unchanged.
- [ ] Cross-clinic switch still reloads data with no mix-up.

---

## As Built

### P1 (2026-12-22)

What was built:

- **Tokens:** the teal ramp, the accent and tint roles, the `layout` spacing, the motion durations and easing, and the width limits renamed to `content`, `reading` and `form` (`tokens.json`, `generate.ts`). Every new colour pair is in `pairings.ts`.
- **R1 fixed:** `max-w-content` and `max-w-reading` now exist. A spec fails if any `max-w-*` class names a width that does not exist.
- **R4 fixed:** `Button` adds `no-underline`, so a link shaped as a button is not underlined.
- **Type:** headings balance; `.num` added.
- **Spacing lint rule**, and the off-scale values moved:
  - card and tile padding `p-5` to `p-6`;
  - `Card` `px-5 pt-5` to `px-6 pt-6`;
  - button padding `px-5` to `px-6`;
  - tab padding `px-5` to `px-4` (it gives tabs a little more room on phones);
  - `py-10` to `py-12` (pages outside the shell, the auth layout, the empty state, the shared prescription);
  - `gap-10` to `gap-12` (platform overview);
  - `gap-1.5` to `gap-2` (field label to control, date parts, status pill).
- **`STATUS_TONES`**, read by all 7 status pill files. The mapping did not change.
- **My account** lost its `mx-auto`: with the width limit working it showed centred, unlike every other page.

Tests added (written first, seen failing):

- `tokens.build.spec.ts`: the revamp foundations, and the check that every `max-w-*` class exists.
- `tokens.contrast.spec.ts`: the accent and tint pairings; accents and tints are never a foreground.
- `status-tones.spec.ts`: the map, one tone per word, red only for a cancelled appointment.
- `button.spec.tsx`: a button-shaped link has `no-underline`.
- `src/index-css.spec.ts`: heading balance and `.num`.
- `scripts/eslint-rules.spec.ts`: what the spacing rule rejects and accepts, and the print and TV exemptions.

Deviations from the plan above:

- **Layout tokens:** one value per token (`card`, `card-wide`) instead of responsive values, because a CSS variable holds one value. They are not used yet; P2's `PageLayout` and `Card` use them.
- **Half-step margins:** allowed, not banned. They are optical nudges (`mt-0.5` on icons next to text, `-mb-0.5` under tabs), not layout rhythm.
- **The lint rule** exempts printed documents and the TV display, which use points and screen units.
- **Status icons:** the per-status icons in §2.2 wait for P4. P1 changes no visible status.

Not done in P1, by design: no component uses the new accents, tints or layout tokens yet (P2). The `accent-*`-on-`Button` lint of Q12 comes with P2, when accents are first used.

Checks run:

- `npm test`: 203 files, 3,077 specs pass. The Manila time-zone pass (`src/lib`, `src/test`) also passes.
- `lint`, `format:check`, `typecheck` and `tokens:check` pass. Storybook builds, and axe passes on every story.
- The startup JavaScript is unchanged at 165.8 of 170 kB.
- Chromium e2e against the real API: every spec passes except one test.
  - The failing test is `consultations.spec.ts` › "the nurse": "Past consultations" shows none. It fails the same way on the code before P1 (checked by running it on that commit), so it is not caused by P1. It is not investigated here.

Not verified: Firefox and WebKit, the 820 px width, and most pages in the browser (see §2.4).

### P2 (2026-12-22)

What was built:

- **Card:** padding from the layout tokens (`px-card md:px-card-wide`); a `padded` prop; a linked card shows a primary border on hover.
- **PageHeader:** `back`, `lead` and `details` replace the breadcrumbs. The title and actions share one row from `md` and stack on phones. The back link gets a 44 px target whatever link the page passes in.
- **New patterns:** `PageLayout` (width `content`, `reading` or `form`, and the section gap), `FilterBar` (a labelled group, one row of filters aligned at the top, the count below it, announced politely) and `CenteredMessage` (icon, title, text, one way back).
- **DataTable:** a column `kind` (`text`, `date`, `time`, `number`, `status`). Only `text` wraps; `number` aligns right with tabular figures. The same holds on phone cards. `EmailText` breaks an email only after `@` and `.`.
- **Pagination:** "Showing …" on the left; Per page, Previous, the page and Next together on the right. Each group wraps only when the screen is narrower than it (it must, at 360 px).
- **Dialog:** a fixed header (title and Close on one line) and footer; only the body scrolls.
- **Tabs:** the row never wraps and scrolls sideways. `LinkTabs` is the same look for sections that are pages; Clinic, Staff and Reports use it through `renderRouterLink` (`src/lib/app-link.tsx`), which replaced three hand-written tab rows.
- **PasswordField:** "Show" / "Hide" inside the field on the right, 44 px, `aria-pressed`.
- **Avatar:** three tints picked from a hash of the id (the name if there is no id), so a rename keeps the colour; sizes `sm`, `md`, `lg`.
- **EmptyState** takes a `topic`; **LoadingState** shows a page-shaped skeleton (`list`, `record`, `form`) from the start, and the text after 1 s.
- **Shell:** sidebar groups (Clinical, Management, Insights, Platform), a brand row as tall as the top bar, a narrow labelled collapse kept in preferences (`sidebarCollapsed`), a sticky side bar, a one-row 56 px top bar, a one-line user menu, and at most 4 phone tabs. Tablets now use the narrow side bar; the tablet "Menu" sheet is gone.
- **Lint:** Q12 is in: an `accent-*` or `surface-tint-*` class on a `Button` is an error. The hard-coded text rule now accepts text in an element inside `<Trans>`.

Tests added (written first, seen failing):

- `card.spec`, `nav-chrome.spec` (PageHeader, Avatar, UserMenu), `page-layout.spec`, `filter-bar.spec`, `centered-message.spec`, `data-table.spec` (kinds, `EmailText`), `pagination.spec` (one row, wrapping), `dialog.spec` (only the body scrolls), `navigation-bits.spec` (tab rows, `LinkTabs`), `text-fields.spec` (the toggle), `state-views.spec` (topics, skeleton shapes).
- `app-shell.spec`: groups, hidden empty groups, the brand row, the one-row banner, the sticky side bar, the collapse toggle and the remembered choice, 4 phone tabs.
- `routes.spec`: the real side bar groups, the brand, the collapse kept across a reload; the admin items behind "More".
- `preferences.spec` (`sidebarCollapsed`) and `scripts/eslint-rules.spec.ts` (the `<Trans>` text rule, the accent-on-Button rule, the TV exemption).

Deviations from the plan above:

- **Narrow side bar is 128 px, not 72 px.** "Appointments" and "Consultations" do not fit under an icon in 72 px at the 16 px text floor, and labels never wrap.
- **User menu shows the full name, not the first name.** It is cut with an ellipsis when long. On phones the name is screen-reader text in the trigger and heads the open menu, so the top bar stays one row at 320 px.
- **Phone tab bar:** at most 4 tabs in all (3 plus "More" when there are more items), sharing the width, so every label fits at 320 px.
- **EmptyState** uses lucide icons in a teal circle, not custom SVGs: no new artwork to maintain, and the same look.
- **Skeletons** pulse (`animate-pulse`) instead of a 1.5 s shimmer: Tailwind's built-in needs no new keyframes.
- **Tabs** have no fade edge and do not scroll the active tab into view: the scrolling row alone fixes the wrapping, and a fade would hide part of a label.
- **The DataTable `email` and `actions` kinds** became the `EmailText` helper and the existing row actions: an email usually sits under a name, not in its own column.
- **The password toggle's name is a Lingui message, not an `aria-label`.** `<Trans>Show <span className="sr-only">password</span></Trans>` reads "Show password". An `aria-label` named "Show password" made `getByLabel('Password')` match two elements, so the field no longer had a single "Password" label. The lint rule was changed to allow text in an element inside `<Trans>`.
- **The clinic name in the top bar is not cut.** The existing spec requires it in full; it gets tight line height instead.

Not done in P2, by design: pages adopt `PageLayout`, `FilterBar` and the column kinds in P3 and P4, and `CenteredMessage` in P5.

Checks run:

- `npm test`: 206 files, 3,159 specs pass. The Manila time-zone pass (`src/lib`, `src/test`): 247 pass.
- `lint`, `format:check`, `typecheck` and `tokens:check` pass. Storybook builds, and axe passes on every story (232).
- The startup JavaScript is 166.7 of 170 kB (165.8 after P1).
- The Chromium e2e suite against the real API passes, except "the nurse opens an unsigned consultation", which also fails on the code before P1. Its first run found pages that scrolled sideways at 360 px (the pagination row did not wrap) and a 27 px back link; both were fixed, spec first.

Risks:

- **Tablet tables:** at 820 px the narrow side bar takes 128 px, so the Staff table scrolls sideways inside its box. P4 cuts the Staff columns.

### P3 (2026-12-22)

What was built:

- **Home:** a greeting by the hour in the clinic's zone ("Good morning, Olivia."), skipping a leading title (Q5); the day and clinic under it; "Up next" and "Today" from the existing day list of the remembered (or first) branch (Q4), a practitioner's own day for a practitioner; quick actions and "Getting started" by permission.
- **Appointments (day and week):** `PageHeader` (Book, and "Register a walk-in" under More actions), one `FilterBar` (branch, practitioner, day or week moves, the Day / Week switch), column kinds, row actions as the next step plus a "More" menu, the empty day with a calendar icon and Book. The week uses a container query for seven columns and a sideways row on tablets; its times use the short range.
- **Patients:** list with `PageHeader`, a `FilterBar` holding the search and "Show archived" with the count under it, `code` columns for the number and phone. Record with the actions in the header (`usePatientActions`), the number with Copy, the age and sex as details, and two columns from 64em. Register and edit forms at form width, sex choices in a row.
- **Consultations:** `PageHeader` with the lead line, the practitioner picker in a `FilterBar`, `code` and `date` columns, the empty text.
- **My schedule:** no back link on your own page, the actions in the header (`usePractitionerActions`), the weekly schedule card with its Edit action, cards for the details and the prescription settings, times on one line.
- **Design system:** `ActionMenu` (PageHeader's More actions moved onto it), the DataTable `code` kind, `RadioGroup layout="row"`. `useGoTo()` (`src/lib/app-link.tsx`) for a menu item that opens a page.

Tests added or changed (written first, seen failing):

- New: `HomePage.spec` (rewritten: greeting by clinic hour and titles, Up next for the front desk and a doctor, the day's counts, no request without `appointments.read`, quick actions, Getting started), `action-menu.spec`, `appointment-time.spec` (the short range).
- Extended: `DayViewPage.spec` (filter bar, Day / Week switch, no-wrap cells, empty day with Book, walk-in under More actions, next step plus More), `WeekViewPage.spec` (filter bar, seven columns or a row, short times), `PatientsPage.spec`, `PatientPage.spec`, `RegisterPatientPage.spec`, `EditPatientPage.spec`, `ConsultationsPage.spec`, `PractitionerPage.spec`, `use-practitioner-actions.spec` (was `PractitionerActions.spec`), `data-table.spec` (`code`), `choice-fields.spec` (row layout).
- Changed because the requirement changed: the "Welcome" heading in `routes.spec` and in the e2e specs (now `HOME_GREETING` in `tests/e2e/fixtures/test.ts`), the empty-day text, Edit and Archive behind More actions in `patient-registration.spec`, Deactivate behind More actions in `practitioner-management.spec`.

Deviations from the plan above:

- **Row actions keep the next step as a button.** Check in is the front desk's most frequent action and Start consultation the doctor's; a menu would double the presses for both. Edit, No-show and Cancel go in the menu. There is no separate "Open" link: the time opens the appointment.
- **Week columns** use a container query (seven columns from a 72rem content area), not the 80em screen width: with the side bar open, a 1280 px screen leaves each of seven columns too narrow for a time.
- **"Go to a day"** stays the typed date field with its calendar button: a button opening a popover that holds a field with its own calendar popover would nest two popovers.
- **Patient record:** the clinical summary stays first (allergies before anything else); no avatar in the header.
- **Register form:** there is no civil status field; the sex choices use a row, not a two-column grid.
- **Consultations:** no date range until `GET /encounters` has date filters (D-37); the status stays as tabs.
- **My schedule:** Edit profile stays the primary action and Edit weekly schedule is the card's action, rather than "Edit schedule" in the header; the details and prescription cards stack.
- **Home "Getting started"** has no "until done": nothing records that a step was done.

Checks run:

- `npm test`: 207 files, 3,205 specs pass; the Manila pass (`src/lib`, `src/test`) 247, and the new Home and Appointments specs also pass in Manila time.
- `lint`, `format:check`, `typecheck` pass. Storybook builds, and axe passes on every story (238).
- The startup JavaScript is 166.9 of 170 kB.
- The Chromium e2e suite against the real API passes, except "the nurse opens an unsigned consultation", which also fails on the code before P1. Its first run found two problems, both fixed spec first:
  - A dialog opened from a "More" menu lost its focus to the menu's button. `ActionMenu` now runs the chosen action after the menu has closed and given focus back, so the dialog keeps focus on its safe choice and returns it to "More actions".
  - A long unbroken name in a `PageHeader` title pushed the page sideways at 360 px. The title now breaks (`break-words`).

### P4 (2026-12-22)

What was built:

- **One status component:** `RecordStatus kind status` (`patterns/record-status.tsx`) shows the word, the §2.2 icon and the tone. It replaced the 7 pill files; `StatusPill` gained an `icon` prop and never wraps. Practitioners and Services had their Active / Inactive pills written in place, so they became `practitioner` and `service` kinds in `STATUS_TONES`.
- **Staff:** `PageHeader`, a `FilterBar` "Find staff" (search and Status) with the count under it; the name with an avatar and the email under it (`EmailText`); status and joined on one line.
- **Invitations:** Invite someone in the header, a `FilterBar` with Status and the count, `EmailText`, dates and status on one line.
- **Practitioners:** `PageHeader` with Add a practitioner, a `FilterBar` with Branch and a visible count, `RecordStatus`.
- **Clinic:** Profile at `reading` width with Details, Contact, Appointment reminders and the clinic's data as `Card`s (no shadow). Branches and Services with `PageHeader`, a `FilterBar` and the count; Services' length and price align right and do not wrap.
- **Reports:** `PageHeader`, and one `FilterBar` for the period, the grouping, the branch and a custom range.
- **Audit log:** `PageHeader`, one `FilterBar` (dates, staff member, actions, Apply). The dates are the new `DateRangePicker`.
- **My account:** `reading` width, `PageHeader`, each part a `Card`, `DetailRow` for the summary (the private `sm:w-40` row is gone), the email with `EmailText`, each form `max-w-form` with its own Save.
- **Design system:** `Card labelledBy` (a named region) and `CardHeader id`; `DateRangePicker` is one button with the range in words, opening a calendar and the typed dates; `formatPlainDateRange` in `src/lib/datetime/plain-date.ts`.

Tests added or changed (written first, seen failing):

- New: `record-status.spec` (every status: word, icon, tone, no wrap, axe).
- Extended: `StaffListPage.spec`, `InvitationsPage.spec`, `PractitionersPage.spec`, `BranchesPage.spec`, `ServicesPage.spec`, `ClinicProfilePage.spec`, `ReportsPage.spec`, `AuditLogPage.spec`, `AccountPage.spec`, `card.spec`, `date-fields.spec` (the range picker), `plain-date.spec` (`formatPlainDateRange`), `status-tones.spec` (the two new kinds).
- Changed because the requirement changed: the Clinic profile's contact moved to its own card; the typed dates are now inside the range picker (`ReportsPage.spec`, `AuditLogPage.spec`); the invitation email is found by its row, since it now has break points. The old `StatusLabel.spec` went with its file; `record-status.spec` covers it.

Deviations from the plan above:

- **The range reads "Dec 1 – 21, 2026", not "1–21 Dec 2026".** It follows every other date in the app ("Dec 7, 2026", en-PH), from `Intl.DateTimeFormat.formatRange`.
- **The range picker's typed dates have no calendar button each.** A calendar button would open a second popover inside the first (see "Go to a day" in P3). The one calendar picks the start, then the end.
- **The reminders switch keeps its own label.** The Switch already writes On or Off right next to its label, so the state word needed no change; a spec now guards it.
- **Patients' Active / Archived** (P3) is still a plain `StatusPill`: P4 did not reach back into P3's pages.
- **Detail pages** (a staff member, a branch, a service, the admin pages) and some P3 cards still have hand-written cards with a shadow. P4 moved the list pages, the clinic profile and My account; P5 sweeps the rest.

Checks run:

- `npm test`: 207 files, 3,262 specs pass; the Manila pass (`src/lib`, `src/test`) 251.
- `lint`, `format:check`, `typecheck` pass; `i18n:extract` run. Storybook builds, and axe passes on every story (244).
- The startup JavaScript is 167.1 of 170 kB; the largest lazy chunk is 21.5 kB (`date-fields`).
- The Chromium e2e suite against the real API passes (167 tests), except "the nurse opens an unsigned consultation", which also fails on the code before P1. One test is skipped, as before: it needs the production nginx image (`E2E_NGINX_ORIGIN`).

### P5 (2026-12-22)

What was built:

- **Auth pages:** `AuthPage` has a brand band (`bg-primary`, white text) that becomes a left panel of 40% from 64em, with the tagline and decorative SVG shapes in the accent colours, and a form column with no card. The sign-in and Forgot password forms check the email's format on blur (`looksLikeEmail`, `src/lib/email.ts`); the sign-in summary shows only after Sign in is pressed.
- **Not found, route error, misconfigured:** `CenteredMessage` with an icon, a plain title and one line. Signed in, the not-found page sits inside a lazily loaded `AuthenticatedShell`, so the shell stays out of the startup JavaScript. The router's `defaultErrorComponent` (`RouteErrorPage`) catches a failing page where it is, so the shell stays. `StandaloneMain` is the one `<main>` for pages outside the shell. `InShell` moved to `src/lib/in-shell.ts`.
- **Records that cannot be opened:** `RecordNotFound` (patient, practitioner, service, appointment, consultation).
- **Copy pass (§5.1):** every error message in `error-messages.ts`, the rate-limit text and the sign-in notices are in the warm voice (no "Please", no "!"; a spec guards both). New empty states: Patients, Staff, Users and Clinics searches name what was typed; Services, Practitioners and Branches say what to add.
- **Leftover cards and headers:** the detail and form pages that P3 and P4 skipped now use `PageLayout` and `PageHeader`; every `shadow-*` on a page is gone. Users and Clinics have a `FilterBar` and column kinds. Two lint rules keep it so: no `shadow-<n>` and no hand-written `<h1>` in `src/features`, `src/app` and `src/routes` (listed exceptions in `eslint.config.js`).
- **Patients' status:** the new `patient` kind in `STATUS_TONES` (Active, Archived with its icon), so no page keeps a plain pill for a record status.

Tests added or changed (written first, seen failing): `AuthPage.spec`, `email.spec`, `login-form.spec` and `account-forms.spec` (blur check, summary after submit), `NotFoundPage.spec`, `RouteErrorPage.spec`, `MisconfiguredPage.spec`, `centered-message.spec` (`RecordNotFound`), `error-messages.spec`, `record-status.spec` and `status-tones.spec` (patient kind), `UsersListPage.spec`, `ClinicsListPage.spec`, `PatientsPage.spec`, `select-fields.spec`, `nav-chrome.spec` (lead breaks), `scripts/eslint-rules.spec.ts` (the two rules). Changed because the wording changed: the copy in about 15 specs and 3 e2e specs ("No patients match “…”", "No staff match “…”").

Deviations from the plan above:

- **Not found keeps "Go to the home page"** as its one action, and no illustration: an icon in the message instead.
- **The invite dialog keeps its own email check**; only Sign in and Forgot password got the blur check.
- **Lint exceptions for `<h1>`:** the sign-in frame, the clinic picker, Home's greeting, the appointment heading that takes focus and the public prescription page.
- **A page outside the shell** (not found when signed out, error, misconfigured) uses `StandaloneMain`; there is no separate layout component for it.

Checks run:

- `npm test`: 209 files, 3,366 tests pass; the Manila pass (`src/lib`, `src/test`) 260. `lint`, `format:check`, `typecheck`, `tokens:check`, `api:check` pass; `i18n:extract` run (1,470 messages).
- `build` passes; the startup JavaScript is 168.4 of 170 kB (a static import of the shell had made it 200 kB; the lazy load fixed it). Storybook builds and axe passes on all 246 stories.
- Playwright against the real API (a throwaway database): **Chromium** all pass (153 of 154, the Staff spec rerun after its copy change) except the nurse "opens an unsigned consultation", which also failed before P1; one test skipped (needs the nginx image). **Firefox** 33 pass, the rest skip by design (data-creating specs run on Chromium only), and one fails: axe crashes the Firefox page on a patient record at 360 px. The same crash happens on the P4 commit, so P5 did not cause it; not yet explained.

Not verified:

- **WebKit** was not run: this machine lacks its system libraries (`docker compose run --rm e2e` has them).
- **Visual and assistive-technology items of §8** were not done: screenshots at five widths, 200% and 400% zoom by hand, forced colours, a screen reader pass, and a before and after network log compare. Axe and the e2e overflow checks cover part of this.

