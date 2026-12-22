import { useLingui } from '@lingui/react/macro';
import { ArrowLeft } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';

import { messageForError, messageForFieldError } from '@/api/error-messages.ts';
import { asApiError, type ApiError } from '@/api/errors.ts';
import { useSession } from '@/api/session/session-store.ts';
import { Alert } from '@/design-system/components/alert.tsx';
import { Button } from '@/design-system/components/button.tsx';
import { Checkbox, RadioGroup } from '@/design-system/components/choice-fields.tsx';
import { SelectField } from '@/design-system/components/select-fields.tsx';
import { ErrorState, LoadingState } from '@/design-system/components/state-views.tsx';
import { TextArea, TextField } from '@/design-system/components/text-fields.tsx';
import { notify } from '@/design-system/components/toast.tsx';
import {
  FormErrorSummary,
  type SummaryEntry,
} from '@/design-system/patterns/form-error-summary.tsx';
import { PageHeader } from '@/design-system/patterns/page-header.tsx';
import { PageLayout } from '@/design-system/patterns/page-layout.tsx';
import { NoAccess } from '@/design-system/patterns/permission.tsx';
import { MySignature, RemoveSignature } from '../signature/MySignature.tsx';
import { usePractitioner, type Practitioner } from '@/features/practitioners/api/practitioners.ts';
import {
  isPractitionerNotFound,
  PractitionerNotFound,
} from '@/features/practitioners/record/PractitionerNotFound.tsx';
import { AppLink } from '@/lib/app-link.tsx';
import { can } from '@/lib/permissions.ts';
import { LeaveGuard } from '@/lib/leave-guard.tsx';
import { SaveFailure, useKeptForClinic, useOpenedClinic } from '@/lib/opened-clinic.tsx';
import { usePageTitle } from '@/lib/use-page-title.ts';

import {
  usePrescriptionTemplate,
  useSavePrescriptionTemplate,
  type PrescriptionTemplate,
} from '../api/template.ts';
import { PrescriptionSpecimen } from './PrescriptionSpecimen.tsx';
import { maySetUpPrescriptions } from './settings-access.ts';
import {
  bodyFrom,
  emptyLine,
  formFieldOf,
  hasChanges,
  MAX_HEADER_LINES,
  PAPER_SIZES,
  problemsIn,
  valuesFrom,
  type PaperSize,
  type Problem,
  type SettingsValues,
} from './template-form-values.ts';

function Section({
  title,
  anchor,
  children,
}: {
  title: string;
  /** The `id` of the section, for a link to it. */
  anchor?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      id={anchor}
      aria-labelledby={id}
      className="flex flex-col gap-4 rounded-lg border border-divider bg-surface p-6"
    >
      <h2 id={id} className="text-h3">
        {title}
      </h2>
      {children}
    </section>
  );
}

function SettingsForm({ template }: { template: PrescriptionTemplate }) {
  const { t } = useLingui();
  const clinic = useOpenedClinic();
  const save = useSavePrescriptionTemplate();
  const saved = template;
  // The saved values change only when a newer template arrives (a save, or a read after a conflict).
  const savedValues = useMemo(() => valuesFrom(saved), [saved]);
  // null: the form shows what is saved; otherwise what the person is typing.
  const [edits, setEdits] = useState<SettingsValues | null>(null);
  const values = edits ?? savedValues;
  const dirty = hasChanges({ values, saved });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [summary, setSummary] = useState<SummaryEntry[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [failure, setFailure] = useState<ApiError>();
  const [conflict, setConflict] = useState(false);
  const [unchanged, setUnchanged] = useState(false);
  const busy = useRef(false);
  const container = useRef<HTMLFormElement>(null);
  const focusNext = useRef<string[]>([]);
  useEffect(() => {
    if (focusNext.current.length === 0) return;
    const target = focusNext.current
      .map((selector) => container.current?.querySelector<HTMLElement>(selector))
      .find((element) => element);
    focusNext.current = [];
    target?.focus();
  });
  const latest = useRef(dirty);
  useEffect(() => {
    latest.current = dirty;
  });

  const lineLabel = (index: number) => {
    const number = index + 1;
    return t`Header line ${number}`;
  };
  const footerLabel = t`Footer note`;

  function labelOf(field: string): string {
    if (field === 'footerNote') return footerLabel;
    const match = /^headerLines\.(\d+)$/.exec(field);
    return match ? lineLabel(Number(match[1])) : t`Header lines`;
  }

  function messageOf(problem: Problem): string {
    if (problem.kind === 'required') return t`Enter the line or remove it.`;
    if (problem.kind === 'too-many') return t`A prescription has at most 3 header lines.`;
    const limit = problem.limit;
    return t`At most ${limit} characters.`;
  }

  function show(problems: { field: string; message: string }[]): void {
    setErrors(Object.fromEntries(problems.map(({ field, message }) => [field, message])));
    setSummary(
      problems.map(({ field, message }) => ({ name: field, label: labelOf(field), message })),
    );
    setAttempt((count) => count + 1);
  }

  function update(change: (current: SettingsValues) => SettingsValues): void {
    setUnchanged(false);
    setEdits(change(values));
  }

  function addLine(): void {
    focusNext.current = [`[name="headerLines.${String(values.lines.length)}"]`];
    update((current) => ({ ...current, lines: [...current.lines, emptyLine()] }));
  }

  function removeLine(index: number): void {
    focusNext.current = ['[data-action="add"]', '[name="footerNote"]'];
    update((current) => ({ ...current, lines: current.lines.filter((_, at) => at !== index) }));
  }

  async function submit(): Promise<void> {
    if (busy.current) return;
    setFailure(undefined);
    setConflict(false);
    if (!dirty) {
      setUnchanged(true);
      return;
    }
    const problems = problemsIn(values);
    show(problems.map((problem) => ({ field: problem.field, message: messageOf(problem) })));
    if (problems.length > 0) return;
    busy.current = true;
    try {
      await save.mutateAsync({
        profileId: saved.profileId,
        tenantId: clinic.tenantId,
        body: bodyFrom({ values, version: saved.version }),
      });
      setEdits(null);
      show([]);
      notify.success(t`Prescription settings saved.`);
    } catch (error) {
      const apiError = asApiError(error);
      if (apiError.code === 'VERSION_CONFLICT') {
        setConflict(true);
      } else if (apiError.code === 'VALIDATION_FAILED' && apiError.details.length > 0) {
        show(
          apiError.details.map((detail) => ({
            field: formFieldOf(detail.field),
            message: messageForFieldError(detail),
          })),
        );
      } else {
        setFailure(apiError);
      }
    } finally {
      busy.current = false;
    }
  }

  const paperLabels: Record<PaperSize, string> = {
    half_letter: t`Half letter (5.5 × 8.5 in)`,
    a5: t`A5 (148 × 210 mm)`,
    letter: t`Letter (8.5 × 11 in)`,
    a4: t`A4 (210 × 297 mm)`,
  };

  return (
    <form
      ref={container}
      noValidate
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <LeaveGuard shouldBlock={() => latest.current} />
      <FormErrorSummary errors={summary} focusKey={attempt} />
      {conflict && (
        <Alert variant="warning">
          <p>{t`Someone else saved these settings first.`}</p>
          <p>{t`What you typed is still here. Check it, then save again.`}</p>
        </Alert>
      )}
      {failure && <SaveFailure error={failure} openedIn={clinic} />}

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-1 font-semibold">{t`Header lines`}</legend>
        <p className="text-ink-secondary">
          {t`Printed under your name and specialization: a sub-specialty, an affiliation.`}
        </p>
        {values.lines.map((line, index) => (
          <div key={line.key} className="flex flex-col gap-2">
            <TextField
              name={`headerLines.${String(index)}`}
              label={lineLabel(index)}
              autoComplete="off"
              value={line.text}
              error={errors[`headerLines.${String(index)}`]}
              onChange={(event) => {
                const text = event.target.value;
                update((current) => ({
                  ...current,
                  lines: current.lines.map((row, at) => (at === index ? { ...row, text } : row)),
                }));
              }}
            />
            <div>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  removeLine(index);
                }}
              >
                {t`Remove line ${index + 1}`}
              </Button>
            </div>
          </div>
        ))}
        {values.lines.length < MAX_HEADER_LINES ? (
          <div>
            <Button type="button" variant="secondary" data-action="add" onClick={addLine}>
              {t`Add line`}
            </Button>
          </div>
        ) : (
          <p className="text-ink-secondary">{t`A prescription has at most 3 header lines.`}</p>
        )}
      </fieldset>

      <TextArea
        name="footerNote"
        label={footerLabel}
        optional
        rows={3}
        value={values.footerNote}
        hint={t`Printed at the foot of the page, for example when to come back.`}
        error={errors.footerNote}
        onChange={(event) => {
          const footerNote = event.target.value;
          update((current) => ({ ...current, footerNote }));
        }}
      />

      <Checkbox
        label={t`Print the doctor’s hours at the branch`}
        checked={values.showClinicHours}
        onCheckedChange={(checked) => {
          update((current) => ({ ...current, showClinicHours: checked === true }));
        }}
      />

      <RadioGroup
        legend={t`Signature`}
        options={[
          { value: 'embed', label: t`Place the stored signature` },
          { value: 'wet', label: t`Leave a line to sign by hand` },
        ]}
        value={values.signature}
        onChange={(signature) => {
          update((current) => ({
            ...current,
            signature: signature === 'wet' ? 'wet' : 'embed',
          }));
        }}
      />

      <SelectField
        label={t`Paper size`}
        options={PAPER_SIZES.map((size) => ({ value: size, label: paperLabels[size] }))}
        value={values.paperSize}
        onChange={(paperSize) => {
          update((current) => ({
            ...current,
            paperSize: PAPER_SIZES.find((size) => size === paperSize) ?? current.paperSize,
          }));
        }}
      />

      {unchanged && <p role="status">{t`Nothing to change.`}</p>}
      <div>
        <Button type="submit" loading={save.isPending} loadingText={t`Saving…`}>
          {t`Save settings`}
        </Button>
      </div>
    </form>
  );
}

function Settings({ profileId }: { profileId: string }) {
  const { t } = useLingui();
  usePageTitle(t`Prescription settings`);
  const clinic = useOpenedClinic();
  const practitioner = usePractitioner(profileId);
  const template = usePrescriptionTemplate(profileId);
  // What was read while this clinic was the open one: a clinic switched in another tab reloads the
  // queries and must not empty the form.
  const person = useKeptForClinic({ data: practitioner.data, tenantId: clinic.tenantId });
  const read = useKeptForClinic({ data: template.data, tenantId: clinic.tenantId });

  const failed = practitioner.isError ? practitioner : template.isError ? template : undefined;
  if (!person || !read) {
    if (failed) {
      const error = asApiError(failed.error);
      if (isPractitionerNotFound(error)) return <PractitionerNotFound />;
      return (
        <ErrorState
          message={messageForError(error)}
          requestId={error.requestId}
          onRetry={() => {
            void practitioner.refetch();
            void template.refetch();
          }}
        />
      );
    }
    return <LoadingState label={t`Loading the prescription settings…`} />;
  }
  return <Page practitioner={person} template={read} />;
}

function Page({
  practitioner,
  template,
}: {
  practitioner: Practitioner;
  template: PrescriptionTemplate;
}) {
  const { t } = useLingui();
  const name = practitioner.displayName;
  const session = useSession();
  const permissions = session.status === 'signed-in' ? session.permissions : [];
  // The doctor themselves sign and may store a signature; a manager may only remove one.
  const own =
    session.status === 'signed-in' &&
    session.practitionerProfileId === practitioner.id &&
    can(permissions, 'encounters.sign');
  const unsignable = template.embedSignature && !template.hasActiveSignature;
  return (
    <PageLayout width="reading">
      <PageHeader
        title={t`Prescription settings`}
        lead={name}
        back={
          <AppLink
            href={`/practitioners/${practitioner.id}`}
            className="inline-flex items-center gap-2"
          >
            <ArrowLeft aria-hidden="true" className="size-5" />
            {t`Back to ${name}`}
          </AppLink>
        }
      />
      {unsignable && (
        <Alert variant="warning">
          <p>
            {t`Prescriptions cannot be signed until a signature is stored or the hand line is chosen.`}
          </p>
          {own && (
            <a href="#my-signature" className="inline-flex min-h-target items-center text-link">
              {t`My signature`}
            </a>
          )}
        </Alert>
      )}
      <Section title={t`Settings`}>
        <SettingsForm template={template} />
      </Section>
      {own ? (
        <Section title={t`My signature`} anchor="my-signature">
          <MySignature profileId={practitioner.id} />
        </Section>
      ) : (
        template.hasActiveSignature && (
          <Section title={t`Signature`}>
            <RemoveSignature profileId={practitioner.id} name={name} />
          </Section>
        )
      )}
      <Section title={t`Specimen`}>
        <PrescriptionSpecimen practitioner={practitioner} />
      </Section>
    </PageLayout>
  );
}

/**
 * A doctor's prescription template and a specimen of it (P10-55 to P10-57), for the doctor themselves
 * or anyone who manages practitioners. Anyone else sees "no access" and nothing is asked.
 */
export function PrescriptionSettingsPage({ profileId }: { profileId: string }) {
  const session = useSession();
  if (session.status !== 'signed-in') return null;
  const may = maySetUpPrescriptions({
    permissions: session.permissions,
    ownProfileId: session.practitionerProfileId,
    profileId,
  });
  return may ? <Settings profileId={profileId} /> : <NoAccess />;
}
