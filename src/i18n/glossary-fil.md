# Filipino glossary

For the translator and the reviewer of `locales/fil.po` (plans/16-filipino.md §4.1, 16.3). It keeps one
word for each clinic term across every screen. The Filipino column is filled by the translator and agreed
with the reviewer; nothing here is a machine translation.

## Terms that stay in English

Proposed; the translator proposes changes and the reviewer decides (Q78).

| Term                                     | Why                            |
| ---------------------------------------- | ------------------------------ |
| DocTayo                                  | The product's name             |
| Clinic and branch names, people's names  | What people typed              |
| Medicine names, doses and units (mg, mL) | Written as on the prescription |
| ICD-10 codes and diagnosis codes         | Codes                          |
| PhilHealth                               | A name                         |

## One Filipino word per term

| English                  | Filipino | Notes |
| ------------------------ | -------- | ----- |
| appointment              |          |       |
| walk-in                  |          |       |
| check in                 |          |       |
| no-show                  |          |       |
| consultation             |          |       |
| prescription             |          |       |
| sign (a consultation)    |          |       |
| void                     |          |       |
| amend                    |          |       |
| allergy                  |          |       |
| branch                   |          |       |
| practitioner             |          |       |
| front desk, receptionist |          |       |
| clinic admin, owner      |          |       |
| patient number           |          |       |
| sign in, sign out        |          |       |

## Voice

- Warm, short and plain, as in English (plans/17-ui-revamp.md §5.1): say what happened and what to do next.
- Form of address (Q82): to agree with the reviewer, then one choice everywhere.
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
