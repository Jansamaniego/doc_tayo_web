import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';

import { ApiError } from '@/api/errors.ts';
import { sessionStore } from '@/api/session/session-store.ts';
import { Button } from '@/design-system/components/button.tsx';
import { renderWithProviders } from '@/test/render.tsx';

import { CancelDialog } from './CancelDialog.tsx';

const clinic = { tenantId: 'clinic-a', name: 'Sunrise Clinic' };

const apiError = (code: ApiError['code'], details: ApiError['details'] = []) =>
  new ApiError({ status: 400, code, message: 'x', details, requestId: 'req-c' });

function setup({ send = () => Promise.resolve() }: { send?: () => Promise<void> } = {}) {
  const onSend = vi.fn<(reason: string) => Promise<void>>(() => send());
  const onClose = vi.fn();
  function Harness() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <Button
          onClick={() => {
            setOpen(true);
          }}
        >
          Open
        </Button>
        {open && (
          <CancelDialog
            patientName="Juan Dela Cruz"
            clinic={clinic}
            onSend={onSend}
            onClose={() => {
              onClose();
              setOpen(false);
            }}
          />
        )}
      </>
    );
  }
  const view = renderWithProviders(<Harness />);
  return { onSend, onClose, ...view };
}
const open = () => userEvent.click(screen.getByRole('button', { name: 'Open' }));
const confirm = () => userEvent.click(screen.getByRole('button', { name: 'Cancel appointment' }));
const choose = (name: string) => userEvent.click(screen.getByRole('radio', { name }));
const other = () => screen.getByRole('textbox', { name: 'What happened?' });
const shows = async (text: string) => {
  expect((await screen.findAllByText(text)).length).toBeGreaterThan(0);
};

afterEach(() => {
  sessionStore.set({ status: 'signed-out' });
});

describe('CancelDialog', () => {
  it('names the patient, says it cannot be undone and warns against symptoms', async () => {
    setup();
    await open();
    const dialog = screen.getByRole('dialog', { name: 'Cancel the appointment?' });
    expect(dialog).toHaveTextContent('Juan Dela Cruz');
    expect(dialog).toHaveTextContent('This cannot be undone.');
    expect(dialog).toHaveTextContent('Not symptoms: every staff member can read this.');
    expect(screen.getByRole('button', { name: 'Go back' })).toHaveFocus();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(
      await axe(document.body, { rules: { region: { enabled: false } } }),
    ).toHaveNoViolations();
  });

  it('requires a reason', async () => {
    const { onSend } = setup();
    await open();
    await confirm();
    await shows('Choose a reason.');
    expect(onSend).not.toHaveBeenCalled();
  });

  it.each(['Patient called to cancel', 'Practitioner unavailable', 'Booked by mistake'])(
    'sends the quick choice "%s" as the reason',
    async (reason) => {
      const { onSend, onClose } = setup();
      await open();
      await choose(reason);
      await confirm();
      expect(onSend).toHaveBeenCalledWith(reason);
      await waitFor(() => {
        expect(onClose).toHaveBeenCalled();
      });
    },
  );

  it('requires the other reason to be written, ignoring spaces', async () => {
    const { onSend } = setup();
    await open();
    await choose('Other reason');
    await userEvent.type(other(), '   ');
    await confirm();
    await shows('Say why it is cancelled.');
    expect(onSend).not.toHaveBeenCalled();
  });

  it('sends the other reason trimmed, up to 500 characters', async () => {
    const { onSend } = setup();
    await open();
    await choose('Other reason');
    await userEvent.click(other());
    await userEvent.paste(`  ${'x'.repeat(501)} `);
    await confirm();
    await shows('A reason can have at most 500 characters.');
    expect(onSend).not.toHaveBeenCalled();
    await userEvent.clear(other());
    await userEvent.paste(`  ${'x'.repeat(500)}  `);
    await confirm();
    expect(onSend).toHaveBeenCalledWith('x'.repeat(500));
  });

  it('closes with Escape without sending, and returns focus to the button that opened it', async () => {
    const { onSend } = setup();
    await open();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus();
    expect(onSend).not.toHaveBeenCalled();
  });

  it('asks before typed words are lost', async () => {
    const { onClose } = setup();
    await open();
    await choose('Other reason');
    await userEvent.type(other(), 'Moving away');
    await userEvent.keyboard('{Escape}');
    expect(await screen.findByText('Leave without saving?')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('stays open with the choice when the API refuses the reason', async () => {
    setup({
      send: () =>
        Promise.reject(
          apiError('VALIDATION_FAILED', [{ field: 'reason', code: 'TOO_LONG', message: 'x' }]),
        ),
    });
    await open();
    await choose('Booked by mistake');
    await confirm();
    await shows('This is too long.');
    expect(screen.getByRole('radio', { name: 'Booked by mistake' })).toBeChecked();
  });

  it('stays open on another failure, with its request id', async () => {
    setup({ send: () => Promise.reject(apiError('INTERNAL_ERROR')) });
    await open();
    await choose('Booked by mistake');
    await confirm();
    expect(await screen.findByText('Reference: req-c')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('sends once while the first press is still running', async () => {
    const { onSend } = setup({ send: () => new Promise<void>(() => undefined) });
    await open();
    await choose('Booked by mistake');
    await confirm();
    await userEvent.click(await screen.findByRole('button', { name: 'Cancelling…' }));
    expect(onSend).toHaveBeenCalledTimes(1);
  });
});
