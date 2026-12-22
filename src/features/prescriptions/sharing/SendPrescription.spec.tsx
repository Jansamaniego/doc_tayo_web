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
import { encounterAnswer, prescriptionAnswer } from '@/test/encounters.ts';
import { server } from '@/test/msw/server.ts';

const PDF_PATH = `${API}/encounters/${ENCOUNTER_ID}/prescription/pdf`;
const NURSE = ['encounters.read', 'encounters.intake', 'patients.read'];

const signed = (over: Record<string, unknown> = {}) =>
  encounterAnswer({
    id: ENCOUNTER_ID,
    status: 'finalized',
    finalizedAt: '2026-12-07T02:15:00.000Z',
    finalizedBy: { membershipId: 'm1', fullName: 'Dr. Dan Doctor' },
    prescription: prescriptionAnswer({
      prescriptionNumber: 'RX-000001',
      issuedAt: '2026-12-07T02:15:00.000Z',
    }),
    ...over,
  });

/** Answers the PDF (or `answer`), and counts the requests: every one is logged by the server. */
function servePdf(answer?: () => Response) {
  const asked: { tenant: string | null }[] = [];
  server.use(
    http.get(PDF_PATH, ({ request }) => {
      asked.push({ tenant: request.headers.get('x-expected-tenant-id') });
      return (
        answer?.() ??
        new HttpResponse(new Blob(['%PDF-1.7 test'], { type: 'application/pdf' }), {
          headers: {
            'Content-Type': 'application/pdf',
            'Content-Disposition': 'attachment; filename="RX-000001.pdf"',
          },
        })
      );
    }),
  );
  return asked;
}

const group = () => within(screen.getByRole('group', { name: 'Send to the patient' }));

let saved: { url: string; download: string }[] = [];
let revoked: string[] = [];
let shared: ShareData[] = [];

/** A browser whose share sheet takes files (`share` answers as given). */
function shareSheet(share: (data: ShareData) => Promise<void> = () => Promise.resolve()) {
  Object.defineProperty(navigator, 'canShare', {
    configurable: true,
    value: (data: ShareData) => (data.files?.length ?? 0) > 0,
  });
  Object.defineProperty(navigator, 'share', {
    configurable: true,
    value: (data: ShareData) => {
      shared.push(data);
      return share(data);
    },
  });
}

beforeEach(() => {
  saved = [];
  revoked = [];
  shared = [];
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    value: () => `blob:test/${String(saved.length + 1)}`,
  });
  Object.defineProperty(URL, 'revokeObjectURL', {
    configurable: true,
    value: (url: string) => revoked.push(url),
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    saved.push({ url: this.href, download: this.download });
  });
});

afterEach(() => {
  sessionStore.set({ status: 'signed-out' });
  vi.restoreAllMocks();
  Reflect.deleteProperty(URL, 'createObjectURL');
  Reflect.deleteProperty(URL, 'revokeObjectURL');
  Reflect.deleteProperty(navigator, 'canShare');
  Reflect.deleteProperty(navigator, 'share');
});

describe('SendPrescription: the PDF of a signed prescription (10.18)', () => {
  it('offers Download PDF under a signed prescription, and reads nothing by itself', async () => {
    signInWith(NURSE);
    serveConsultation(signed());
    const asked = servePdf();
    const { container } = renderConsultationPage();
    await screen.findByText('RX-000001');
    expect(group().getByRole('button', { name: 'Download PDF' })).toBeInTheDocument();
    expect(asked).toEqual([]);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('downloads the PDF on press, named after the prescription number, and keeps nothing', async () => {
    const user = userEvent.setup();
    signInWith(NURSE);
    serveConsultation(signed());
    const asked = servePdf();
    renderConsultationPage();
    await user.click(await screen.findByRole('button', { name: 'Download PDF' }));
    await waitFor(() => {
      expect(saved).toEqual([{ url: 'blob:test/1', download: 'RX-000001.pdf' }]);
    });
    expect(asked).toEqual([{ tenant: 'clinic-a' }]);
    await waitFor(() => {
      expect(revoked).toEqual(['blob:test/1']);
    });
  });

  it('asks for the PDF again on each press: each download is a logged read', async () => {
    const user = userEvent.setup();
    signInWith(NURSE);
    serveConsultation(signed());
    const asked = servePdf();
    renderConsultationPage();
    const download = await screen.findByRole('button', { name: 'Download PDF' });
    await user.click(download);
    await waitFor(() => {
      expect(saved).toHaveLength(1);
    });
    await user.click(download);
    await waitFor(() => {
      expect(saved).toHaveLength(2);
    });
    expect(asked).toHaveLength(2);
  });

  it('offers nothing on a draft, a voided consultation or without encounters.read', async () => {
    signInWith(DOCTOR.filter((permission) => permission !== 'encounters.document'));
    serveConsultation(encounterAnswer({ id: ENCOUNTER_ID, prescription: prescriptionAnswer() }));
    const draft = renderConsultationPage();
    await screen.findByRole('region', { name: 'Prescription' });
    expect(screen.queryByRole('group', { name: 'Send to the patient' })).toBeNull();
    draft.unmount();

    serveConsultation(
      signed({ status: 'voided', voidedAt: '2026-12-07T03:00:00.000Z', voidReason: 'Wrong' }),
    );
    const voided = renderConsultationPage();
    await screen.findByText('RX-000001');
    expect(screen.queryByRole('group', { name: 'Send to the patient' })).toBeNull();
    voided.unmount();

    signInWith(['patients.read']);
    serveConsultation(signed());
    renderConsultationPage();
    await screen.findByText('RX-000001');
    expect(screen.queryByRole('group', { name: 'Send to the patient' })).toBeNull();
  });

  it('shows no Share button where the browser cannot share files', async () => {
    signInWith(NURSE);
    serveConsultation(signed());
    renderConsultationPage();
    await screen.findByText('RX-000001');
    expect(group().queryByRole('button', { name: 'Share…' })).toBeNull();
  });

  it('shares in two presses: Share… fetches the PDF, Send opens the share sheet at once', async () => {
    const user = userEvent.setup();
    shareSheet();
    signInWith(NURSE);
    serveConsultation(signed());
    const asked = servePdf();
    renderConsultationPage();
    await user.click(await screen.findByRole('button', { name: 'Share…' }));
    const dialog = await screen.findByRole('dialog', { name: 'Share prescription RX-000001' });
    expect(within(dialog).getByText('Check the recipient before sending.')).toBeInTheDocument();
    expect(asked).toHaveLength(1);
    expect(shared).toEqual([]);
    expect(await axe(dialog)).toHaveNoViolations();

    await user.click(within(dialog).getByRole('button', { name: 'Send' }));
    expect(shared).toHaveLength(1);
    const [file] = shared[0]?.files ?? [];
    expect(file?.name).toBe('RX-000001.pdf');
    expect(file?.type).toBe('application/pdf');
    expect(shared[0]?.title).toBe('Prescription RX-000001');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(asked).toHaveLength(1);
  });

  it('says nothing when the person closes the share sheet', async () => {
    const user = userEvent.setup();
    shareSheet(() => Promise.reject(new DOMException('Closed', 'AbortError')));
    signInWith(NURSE);
    serveConsultation(signed());
    servePdf();
    renderConsultationPage();
    await user.click(await screen.findByRole('button', { name: 'Share…' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Send' }),
    );
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('asks to press Send again when the browser refused the share', async () => {
    const user = userEvent.setup();
    let refuse = true;
    shareSheet(() =>
      refuse ? Promise.reject(new DOMException('Too late', 'NotAllowedError')) : Promise.resolve(),
    );
    signInWith(NURSE);
    serveConsultation(signed());
    const asked = servePdf();
    renderConsultationPage();
    await user.click(await screen.findByRole('button', { name: 'Share…' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Send' }));
    expect(
      await within(dialog).findByText('Your browser stopped the share. Press Send again.'),
    ).toBeInTheDocument();
    refuse = false;
    await user.click(within(dialog).getByRole('button', { name: 'Send' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(shared).toHaveLength(2);
    expect(asked).toHaveLength(1);
  });

  it('shows a failed PDF with its reference, and sends nothing', async () => {
    const user = userEvent.setup();
    shareSheet();
    signInWith(NURSE);
    serveConsultation(signed());
    servePdf(() => apiRefusal({ status: 500, code: 'INTERNAL_ERROR' }));
    renderConsultationPage();
    await user.click(await screen.findByRole('button', { name: 'Share…' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      'We could not finish that on our side. Try again, or come back in a minute.',
    );
    expect(alert).toHaveTextContent('req-1');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(shared).toEqual([]);
  });

  it('reads the consultation again when the prescription is not issued after all', async () => {
    const user = userEvent.setup();
    signInWith(NURSE);
    const reads = serveConsultation(signed());
    servePdf(() => apiRefusal({ status: 409, code: 'PRESCRIPTION_NOT_ISSUED' }));
    renderConsultationPage();
    await user.click(await screen.findByRole('button', { name: 'Download PDF' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This prescription is not issued yet. Sign the consultation first.',
    );
    await waitFor(() => {
      expect(reads()).toBe(2);
    });
    expect(saved).toEqual([]);
  });
});
