# ADR-0024: What a clinic's data export contains, and who may take it

Status: **Accepted** (2026-12-18, plans/05 O10–O14; built in sub-phase 6.4, [plans/05-additional-clinic-apis.md](../../plans/05-additional-clinic-apis.md) §6.4, §15).

## Context

A clinic must be able to take its data out (portability under RA 10173, or leaving the service). The export is the largest disclosure the system can make, and it can hold medical records, which owners without a clinical role cannot read.

## Decision

- **Only the owner** (`tenant.export`, not given to clinic admins), with the password again, at most three attempts per user per day.
- **Medical records only when the exporter also holds `encounters.read`.** Otherwise the administrative files only. The export never widens what a person may read.
- **A ZIP of CSV files** with a manifest and a README, streamed with `fflate` from one `REPEATABLE READ, READ ONLY` transaction.
- **Never exported:** password hashes, sessions, tokens, invitations, idempotency records, the outbox, counters and signature images. Share links appear without the id their URL is derived from.
- **Every table and column is decided** in `export-tables.ts`; a test fails when the database has one that is neither exported nor omitted.
- **Logged before the first byte** (`tenant.data_exported`, fail-closed) and every active owner is emailed.

## Alternatives considered

- Any owner gets everything (the clinic is the data controller): would let a non-clinician owner read consultations by exporting them.
- A platform admin exports on request: slow, and puts the platform between a clinic and its data.
- An asynchronous export stored for download: needs object storage (`later.md` L-50).

## Consequences

- An owner without a clinical role cannot take the medical records alone; a doctor who holds the owner role can.
- The download holds a database transaction open, for at most five minutes; a larger or slower export fails part-way and is the trigger for L-50.
