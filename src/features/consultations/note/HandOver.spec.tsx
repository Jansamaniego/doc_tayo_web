import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';

import { sessionStore } from '@/api/session/session-store.ts';
import {
  API,
  apiRefusal,
  DOCTOR,
  ENCOUNTER_ID,
  renderConsultationPage,
  serveConsultation,
  signInWith,
} from '@/test/consultation-page.tsx';
import { encounterAnswer } from '@/test/encounters.ts';
import { server } from '@/test/msw/server.ts';

const member = (id: string, name: string, isActive = true) => ({
  membershipId: id,
  userId: `u-${id}`,
  fullName: name,
  jobTitle: null,
  roles: [],
  practitioner: { profileId: `p-${id}`, displayName: name, specialization: null, isActive },
});

/** The practitioners (counting the reads) and the saves. */
function serve(answer?: (body: Record<string, unknown>) => Response) {
  const asked = { directory: 0 };
  const sent: Record<string, unknown>[] = [];
  const page = (data: unknown[]) => ({
    data,
    meta: { page: 1, pageSize: 100, totalItems: data.length, totalPages: 1 },
  });
  server.use(
    http.get(`${API}/directory`, () => {
      asked.directory += 1;
      return HttpResponse.json(
        page([
          member('m1', 'Dr. Dan Doctor, MD'),
          member('m2', 'Dr. Ben Lim'),
          member('m3', 'Dr. Away', false),
        ]),
      );
    }),
    http.patch(`${API}/encounters/${ENCOUNTER_ID}`, async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      sent.push(body);
      return (
        answer?.(body) ??
        HttpResponse.json({
          data: encounterAnswer({
            id: ENCOUNTER_ID,
            version: 2,
            practitioner: { membershipId: 'm2', profileId: 'p-m2', displayName: 'Dr. Ben Lim' },
          }),
        })
      );
    }),
  );
  return { asked, sent };
}

const practitioner = () => screen.getByText('Practitioner', { selector: 'dt' }).nextElementSibling;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-07T02:00:00.000Z') });
  signInWith(DOCTOR);
});
afterEach(() => {
  vi.useRealTimers();
  sessionStore.set({ status: 'signed-out' });
});

describe('HandOver: changing the practitioner who will sign', () => {
  it('offers active practitioners, saves the change in the queue, and names the new signer', async () => {
    serveConsultation();
    const { sent } = serve();
    const user = userEvent.setup();
    const { container } = renderConsultationPage();
    expect(
      await screen.findByText('Only Dr. Dan Doctor, MD can sign this consultation.'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Change practitioner' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Change practitioner' }));
    const picker = await dialog.findByRole('combobox', { name: 'Practitioner' });
    await waitFor(() => {
      expect(within(picker).getByRole('option', { name: 'Dr. Ben Lim' })).toBeInTheDocument();
    });
    expect(within(picker).queryByRole('option', { name: 'Dr. Away' })).toBeNull();
    expect(await axe(document.body)).toHaveNoViolations();
    await user.selectOptions(picker, 'm2');
    await user.click(dialog.getByRole('button', { name: 'Hand over' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(sent).toEqual([{ version: 1, practitionerMembershipId: 'm2' }]);
    expect(practitioner()).toHaveTextContent('Dr. Ben Lim');
    expect(screen.getByText('Only Dr. Ben Lim can sign this consultation.')).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('asks for a different practitioner than the current one', async () => {
    serveConsultation();
    const { sent } = serve();
    const user = userEvent.setup();
    renderConsultationPage();
    await user.click(await screen.findByRole('button', { name: 'Change practitioner' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Change practitioner' }));
    await dialog.findByRole('option', { name: 'Dr. Ben Lim' });
    await user.click(dialog.getByRole('button', { name: 'Hand over' }));
    expect(dialog.getByRole('combobox', { name: 'Practitioner' })).toHaveAccessibleDescription(
      /Choose another practitioner\./,
    );
    expect(sent).toEqual([]);
  });

  it('says when the chosen practitioner can no longer sign, and reads the list again', async () => {
    serveConsultation();
    const { sent, asked } = serve(() => apiRefusal({ status: 422, code: 'NOT_A_PRACTITIONER' }));
    const user = userEvent.setup();
    renderConsultationPage();
    await user.click(await screen.findByRole('button', { name: 'Change practitioner' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Change practitioner' }));
    await dialog.findByRole('option', { name: 'Dr. Ben Lim' });
    const before = asked.directory;
    await user.selectOptions(dialog.getByRole('combobox', { name: 'Practitioner' }), 'm2');
    await user.click(dialog.getByRole('button', { name: 'Hand over' }));
    await waitFor(() => {
      expect(dialog.getByRole('combobox', { name: 'Practitioner' })).toHaveAccessibleDescription(
        /This practitioner can no longer be chosen\./,
      );
    });
    expect(sent).toHaveLength(1);
    await waitFor(() => {
      expect(asked.directory).toBeGreaterThan(before);
    });
  });

  it('is not offered to a nurse, without the directory, or once signed', async () => {
    signInWith();
    serveConsultation();
    const first = renderConsultationPage();
    await screen.findByText('Main');
    expect(screen.queryByRole('button', { name: 'Change practitioner' })).toBeNull();
    first.unmount();

    signInWith(DOCTOR.filter((permission) => permission !== 'directory.read'));
    serveConsultation();
    const second = renderConsultationPage();
    await screen.findByText('Main');
    expect(screen.queryByRole('button', { name: 'Change practitioner' })).toBeNull();
    second.unmount();

    signInWith(DOCTOR);
    serveConsultation(encounterAnswer({ id: ENCOUNTER_ID, status: 'finalized' }));
    renderConsultationPage();
    await screen.findByText('Main');
    expect(screen.queryByRole('button', { name: 'Change practitioner' })).toBeNull();
    expect(screen.queryByText(/can sign this consultation/)).toBeNull();
  });
});
