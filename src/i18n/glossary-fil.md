# Filipino glossary

For the translator and the reviewer of `locales/fil.po` (plans/16-filipino.md §4.1, 16.3). It keeps one
word for each clinic term across every screen. The first release was translated by Claude (an AI
assistant) at the product owner's request and approved for release by the product owner (16.4), then withdrawn the same day; a review by
clinic staff who speak Filipino is needed before it is released again, and their changes go through the steps below.

## Terms that stay in English

Words that Philippine clinic staff say in English stay in English (Q78, the product owner's choice for the
first release). Write them as in English, with Filipino affixes where a verb needs one (`I-check in`,
`Na-void`, `Mag-sign in`).

| Term                                                                                    | Why                            |
| --------------------------------------------------------------------------------------- | ------------------------------ |
| DocTayo, PhilHealth                                                                     | Names                          |
| Clinic and branch names, people's names                                                 | What people typed              |
| Medicine names, doses and units (mg, mL, mmHg, cm, kg)                                  | Written as on the prescription |
| ICD-10 codes and diagnosis codes                                                        | Codes                          |
| appointment, walk-in, check in, no-show, schedule, branch, clinic, staff, role, status  | Said in English at the desk    |
| practitioner, user, account, access, permission, email, password, link, page, settings  | Said in English                |
| session, field, report, audit log, draft, time zone, Home, Overview, Insights, Platform | Said in English                |
| allergy, diagnosis, amendment, vital signs, blood pressure, heart rate, BMI             | Said in English by clinicians  |
| Subjective, Objective, Assessment, Plan, Chief complaint, Primary, Specialization       | The clinical record's headings |
| Rx, Sig, PRC No., PTR No., PRC license number, Specimen, generic name, brand name       | As printed on a prescription   |
| Active, Inactive, Pending, Expired (statuses)                                           | Said in English                |
| Now serving, queue number (TV display)                                                  | What waiting rooms show        |

## One Filipino word per term

| English                   | Filipino                          | Notes                                        |
| ------------------------- | --------------------------------- | -------------------------------------------- |
| appointment               | appointment                       | Mag-book ng appointment; I-cancel            |
| walk-in                   | walk-in                           | Plural stays `walk-in`                       |
| check in                  | I-check in; Naka-check in         |                                              |
| no-show                   | no-show                           |                                              |
| consultation              | konsulta                          |                                              |
| prescription              | reseta                            | Inisyu (issued)                              |
| medicine, medication      | gamot                             |                                              |
| sign (a consultation)     | pirmahan; Napirmahan; pumirma     | Signature: pirma. Sign by hand: mano-mano    |
| void                      | I-void; Na-void                   |                                              |
| amend                     | amendment; Magdagdag ng amendment | Correction: pagwawasto                       |
| allergy                   | allergy                           | No known allergies: Walang kilalang allergy  |
| condition                 | kondisyon                         | Resolved: Gumaling na. Stopped: Itinigil     |
| entered in error          | maling naitala                    | No longer applies: Hindi na naaangkop        |
| history                   | kasaysayan                        |                                              |
| branch                    | branch                            |                                              |
| practitioner              | practitioner                      |                                              |
| front desk, receptionist  | front desk                        |                                              |
| clinic admin, owner       | clinic admin; may-ari             | The role's name stays `Owner`                |
| patient                   | pasyente                          | Register: I-register                         |
| patient number            | Patient number                    |                                              |
| service                   | serbisyo                          | Free: Libre. Price: Presyo                   |
| reminder                  | paalala                           |                                              |
| invitation                | imbitasyon                        | Revoke: Bawiin                               |
| archive, restore          | I-archive; Ibalik                 |                                              |
| deactivate, suspend       | I-deactivate; I-suspend           |                                              |
| sign in, sign out         | Mag-sign in; Mag-sign out         |                                              |
| save, edit, remove        | I-save; I-edit; Alisin            | Cancel (a dialog): Kanselahin                |
| try again                 | Subukan ulit                      | "again" is always `ulit`                     |
| Loading X…                | Nilo-load ang X…                  | Saving…: Sine-save…                          |
| No X yet                  | Wala pang X                       | No X match “{q}”: Walang X na tugma sa “{q}” |
| Use at most N characters. | Hanggang N character lang.        |                                              |
| {start} to {end}          | {start} hanggang {end}            |                                              |
| (next day)                | (kinabukasan)                     | midnight: hatinggabi                         |

## Voice

- Warm, short and plain, as in English (plans/17-ui-revamp.md §5.1): say what happened and what to do next.
- Form of address (Q82): staff screens say `ka`, `mo`, `iyong`, without `po`. Text a patient reads (the
  public prescription page, the TV display, an example message to a patient) says `kayo`, `ninyo`, `po`.
- People take `si`, `ni`, `kay`: `Pinirmahan ni {signedBy}`, `para kay {name}`.
- A plural uses the same Filipino noun in both cases: `{count, plural, one {# pasyente} other {# pasyente}}`.
- No exclamation marks in errors.

## How a translation is made

1. `npm run i18n:translate -- export fil translate.csv` lists every message with no translation yet, in
   three batches (the order of plans/16-filipino.md 16.3):
   - **1:** sign-in, error messages and what every screen shows;
   - **2:** the front desk's day: Home, Appointments, Patients;
   - **3:** everything else.

   `second read` is `yes` for health, consent and error text: the reviewer reads those twice (Q4a).
   `notes` says what a placeholder such as `{0}` holds; `where` says which screen files use the message.

2. The translator writes the Filipino in the `filipino` column, keeping every `{placeholder}`, every
   `{count, plural, one {…} other {…}}` with both cases, and every numbered tag such as `<0>…</0>`, and
   using the words of this glossary.
3. `npm run i18n:translate -- import fil translate.csv` writes the filled rows into `locales/fil.po`. A row
   whose English changed since the sheet was made is skipped; one that loses a placeholder, plural or tag
   is refused with the reason. Then the reviewer reviews it (below).

## How a review is recorded

1. `npm run i18n:review -- export fil review.csv` lists every translated message that needs a review.
2. The reviewer reads each one in the app (Storybook's Language toolbar, or a staging build) and writes
   `yes` in the `approved` column of the rows that are right.
3. `npm run i18n:review -- record fil review.csv` records those rows in `review/fil.json`. A row whose
   English or Filipino changed after the sheet was made is skipped and must be reviewed again.
4. `npm run i18n:check` (CI) fails a released language with any message missing, not reviewed, changed
   since its review, or broken (a placeholder, plural or tag that differs from the English).
