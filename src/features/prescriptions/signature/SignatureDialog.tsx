import { useLingui } from '@lingui/react/macro';
import { useState } from 'react';

import { messageForFieldError } from '@/api/error-messages.ts';
import { asApiError, type ApiError, type FieldError } from '@/api/errors.ts';
import { Alert } from '@/design-system/components/alert.tsx';
import { Button } from '@/design-system/components/button.tsx';
import { RadioGroup } from '@/design-system/components/choice-fields.tsx';
import { Dialog } from '@/design-system/components/dialog.tsx';
import { Field } from '@/design-system/components/field.tsx';
import { PasswordField } from '@/design-system/components/text-fields.tsx';
import { notify } from '@/design-system/components/toast.tsx';
import {
  FormErrorSummary,
  type SummaryEntry,
} from '@/design-system/patterns/form-error-summary.tsx';
import { ActionWithReason } from '@/design-system/patterns/permission.tsx';
import { useRateLimitReason } from '@/features/auth/rate-limit.ts';
import { SaveFailure, useOpenedClinic } from '@/lib/opened-clinic.tsx';

import { useStoreSignature } from '../api/signature.ts';
import { pngFromFile } from './signature-image.ts';
import { SignaturePad } from './SignaturePad.tsx';

type Way = 'draw' | 'upload';

/**
 * Stores or replaces the doctor's signature (P10-59, P10-60): draw it, or upload a picture, then type
 * the password again. The picture and the password live only in this dialog's state: it is shown only
 * while open, so closing it drops both. Nothing goes in browser storage (P10-63).
 */
export function SignatureDialog({
  open,
  onOpenChange,
  profileId,
  replacing,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profileId: string;
  replacing: boolean;
}) {
  const { t } = useLingui();
  const clinic = useOpenedClinic();
  const store = useStoreSignature();
  const [way, setWay] = useState<Way>('draw');
  const [drawn, setDrawn] = useState<string | null>(null);
  const [uploaded, setUploaded] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [problems, setProblems] = useState<{ image?: string; password?: string }>({});
  const [failure, setFailure] = useState<ApiError>();
  const [again, setAgain] = useState(false);
  const [summary, setSummary] = useState<SummaryEntry[]>([]);
  const [attempt, setAttempt] = useState(0);
  const waitReason = useRateLimitReason(failure);
  const imageLabel = t`Signature`;
  const passwordLabel = t`Current password`;

  function imageMessage(detail: FieldError): string {
    if (detail.code === 'INVALID_FORMAT')
      return t`The picture could not be used. Use a PNG or JPEG.`;
    if (detail.code === 'TOO_LONG') return t`The picture is too large. It can be at most 200 KB.`;
    if (detail.code === 'OUT_OF_RANGE') {
      return t`The picture must be 100 to 2,000 pixels wide and 30 to 1,000 pixels tall.`;
    }
    return messageForFieldError(detail);
  }

  // After a failed save: the problems on their fields and in the summary at the top.
  function refuse(next: { image?: string; password?: string }): void {
    setProblems(next);
    setSummary([
      ...(next.image ? [{ name: 'image', label: imageLabel, message: next.image }] : []),
      ...(next.password
        ? [{ name: 'currentPassword', label: passwordLabel, message: next.password }]
        : []),
    ]);
    setAttempt((count) => count + 1);
  }

  async function choose(file: File | undefined): Promise<void> {
    setUploaded(null);
    setSummary([]);
    setProblems(({ password }) => ({ ...(password && { password }) }));
    if (!file) return;
    if (file.type !== 'image/png' && file.type !== 'image/jpeg') {
      setProblems((current) => ({ ...current, image: t`Choose a PNG or JPEG picture.` }));
      return;
    }
    const result = await pngFromFile(file);
    if (result.status === 'ok') setUploaded(result.dataUrl);
    else {
      setProblems((current) => ({
        ...current,
        image:
          result.status === 'too-small'
            ? t`The picture is too small. It must be at least 100 × 30 pixels.`
            : t`That file could not be read as a picture. Choose another.`,
      }));
    }
  }

  async function save(): Promise<void> {
    setFailure(undefined);
    setAgain(false);
    const image = way === 'draw' ? drawn : uploaded;
    const next: { image?: string; password?: string } = {};
    if (!image) next.image = t`Draw your signature or choose a picture first.`;
    if (password === '') next.password = t`Enter your password.`;
    if (!image || next.password) {
      refuse(next);
      return;
    }
    setProblems({});
    setSummary([]);
    try {
      await store.mutateAsync({
        profileId,
        tenantId: clinic.tenantId,
        imageBase64: image,
        currentPassword: password,
      });
      notify.success(t`Signature stored.`);
      onOpenChange(false);
    } catch (error) {
      const apiError = asApiError(error);
      if (apiError.code === 'VALIDATION_FAILED' && apiError.details.length > 0) {
        const found: { image?: string; password?: string } = {};
        for (const detail of apiError.details) {
          if (detail.field === 'currentPassword') found.password = messageForFieldError(detail);
          else found.image = imageMessage(detail);
        }
        // A wrong password is typed again, never kept in the field.
        if (found.password) setPassword('');
        refuse(found);
      } else if (apiError.code === 'CONFLICT') {
        setAgain(true);
      } else {
        setFailure(apiError);
      }
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={replacing ? t`Replace signature` : t`Store a signature`}
      description={t`It is placed on the prescriptions you sign. Prescriptions already issued keep the signature they were issued with.`}
      dirty={drawn !== null || uploaded !== null || password !== ''}
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              onOpenChange(false);
            }}
          >
            {t`Cancel`}
          </Button>
          <ActionWithReason
            type="button"
            loading={store.isPending}
            loadingText={t`Saving…`}
            reason={waitReason}
            onClick={() => {
              void save();
            }}
          >
            {t`Save signature`}
          </ActionWithReason>
        </>
      }
    >
      <form
        noValidate
        className="flex flex-col gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <FormErrorSummary errors={summary} focusKey={attempt} />
        {again && <Alert variant="warning">{t`Send it again.`}</Alert>}
        {failure?.code === 'NOT_A_PRACTITIONER' ? (
          <Alert variant="danger">
            {t`Your practitioner profile is not active, so a signature cannot be stored.`}
          </Alert>
        ) : (
          failure &&
          failure.code !== 'RATE_LIMITED' && <SaveFailure error={failure} openedIn={clinic} />
        )}
        <RadioGroup
          legend={t`How do you want to add it?`}
          name="image"
          hint={t`Drawing needs a finger, a pen or a mouse. If you cannot draw, upload a picture.`}
          options={[
            { value: 'draw', label: t`Draw` },
            { value: 'upload', label: t`Upload a picture` },
          ]}
          value={way}
          onChange={(value) => {
            setWay(value === 'upload' ? 'upload' : 'draw');
          }}
        />
        {way === 'draw' ? (
          <SignaturePad onChange={setDrawn} />
        ) : (
          <div className="flex flex-col gap-3">
            <Field
              label={t`Picture of your signature`}
              hint={t`A PNG or JPEG. A signature in dark ink on white paper prints best.`}
              error={problems.image}
            >
              {(control) => (
                <input
                  {...control}
                  type="file"
                  accept="image/png,image/jpeg"
                  onChange={(event) => {
                    void choose(event.target.files?.[0]);
                  }}
                />
              )}
            </Field>
            {uploaded && (
              <img
                src={uploaded}
                alt={t`The signature that will be stored`}
                className="max-h-40 w-auto max-w-full self-start rounded-md border border-divider bg-surface p-2"
              />
            )}
          </div>
        )}
        {way === 'draw' && problems.image && <p className="text-danger">{problems.image}</p>}
        <PasswordField
          name="currentPassword"
          label={passwordLabel}
          autoComplete="current-password"
          hint={t`We ask for it to be sure it is you.`}
          value={password}
          error={problems.password}
          onChange={(event) => {
            setPassword(event.target.value);
          }}
        />
      </form>
    </Dialog>
  );
}
