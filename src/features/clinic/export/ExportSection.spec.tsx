import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { axe } from 'vitest-axe';

import { sessionStore } from '@/api/session/session-store.ts';
import { notify, ToastRegion } from '@/design-system/components/toast.tsx';
import * as download from '@/lib/download.ts';
import { server } from '@/test/msw/server.ts';
import { renderWithProviders } from '@/test/render.tsx';

import { ExportSection } from './ExportSection.tsx';

const API = 'http://localhost:3000/api/v1';
const PASSWORD = 'a-secret-password-2026';
const FILE = 'doctayo-export-sunrise-2026-12-22.zip';

function signIn(permissions = ['tenant.export', 'encounters.read']) {
  sessionStore.set({
    status: 'signed-in',
    user: { id: 'me', email: 'me@example.com', fullName: 'Me' },
    memberships: [],
    activeTenantId: 'clinic-a',
    permissions,
    platformRole: 'none',
    practitionerProfileId: null,
    membershipId: null,
  });
}

const zip = (headers: Record<string, string> = {}) =>
  new HttpResponse('PK-bytes', {
    headers: { 'Content-Type': 'application/zip', ...headers },
  });
const named = () => zip({ 'Content-Disposition': `attachment; filename="${FILE}"` });
const failure = ({
  status,
  code,
  details = [],
  headers = {},
}: {
  status: number;
  code: string;
  details?: unknown[];
  headers?: Record<string, string>;
}) =>
  HttpResponse.json(
    { error: { status, code, message: 'x', requestId: 'req-8', details } },
    { status, headers },
  );

function serve(reply: () => Response = named) {
  const requests: { body: unknown; tenant: string | null }[] = [];
  server.use(
    http.post(`${API}/tenant/export`, async ({ request }) => {
      requests.push({
        body: await request.json(),
        tenant: request.headers.get('x-expected-tenant-id'),
      });
      return reply();
    }),
  );
  return requests;
}

const render = () =>
  renderWithProviders(
    <>
      <ExportSection timeZone="Asia/Manila" />
      <ToastRegion />
    </>,
  );

async function open() {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Download the clinic’s data…' }));
  return { user, dialog: screen.getByRole('dialog', { name: 'Download the clinic’s data' }) };
}

async function submit({ password = PASSWORD } = {}) {
  const opened = await open();
  if (password)
    await opened.user.type(within(opened.dialog).getByLabelText(/^Current password/), password);
  await opened.user.click(within(opened.dialog).getByRole('button', { name: 'Download' }));
  return opened;
}

let save: MockInstance<typeof download.saveBlob>;
beforeEach(() => {
  signIn();
  save = vi.spyOn(download, 'saveBlob').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  sessionStore.set({ status: 'signed-out' });
  notify.clear();
});

describe('ExportSection', () => {
  it('is not there without tenant.export', () => {
    signIn(['tenant.settings.manage']);
    renderWithProviders(<ExportSection timeZone="Asia/Manila" />);
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('warns about personal data and the email to every owner', async () => {
    const { container } = render();
    const { dialog } = await open();
    expect(dialog).toHaveTextContent('personal data');
    expect(dialog).toHaveTextContent('Every owner gets an email');
    expect(await axe(container)).toHaveNoViolations();
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('sends the password and the choice to the opened clinic, and saves the file under the server’s name', async () => {
    const requests = serve();
    render();
    const { user, dialog } = await open();
    await user.type(within(dialog).getByLabelText(/^Current password/), PASSWORD);
    await user.click(within(dialog).getByRole('checkbox', { name: 'Include medical records' }));
    await user.click(within(dialog).getByRole('button', { name: 'Download' }));
    expect(await screen.findByText('The file was downloaded.')).toBeInTheDocument();
    expect(requests).toEqual([
      { body: { currentPassword: PASSWORD, includeMedicalRecords: true }, tenant: 'clinic-a' },
    ]);
    const saved = save.mock.calls[0]?.[0];
    expect(saved?.fileName).toBe(FILE);
    expect(await saved?.blob.text()).toBe('PK-bytes');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // The password is nowhere it could stay.
    expect(document.body).not.toHaveTextContent(PASSWORD);
    expect(window.location.href).not.toContain(PASSWORD);
    expect(
      JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage)]),
    ).not.toContain(PASSWORD);
  });

  it('has no medical records box without encounters.read, and sends false', async () => {
    signIn(['tenant.export']);
    const requests = serve();
    render();
    const { dialog } = await submit();
    expect(within(dialog).queryByRole('checkbox')).not.toBeInTheDocument();
    await screen.findByText('The file was downloaded.');
    expect(requests[0]?.body).toEqual({ currentPassword: PASSWORD, includeMedicalRecords: false });
  });

  it('names the file by the clinic’s date when the server gives no name', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-21T17:00:00.000Z') });
    serve(() => zip());
    render();
    await submit();
    await screen.findByText('The file was downloaded.');
    expect(save.mock.calls[0]?.[0].fileName).toBe('doctayo-export-2026-12-22.zip');
    vi.useRealTimers();
  });

  it('asks for the password before sending anything', async () => {
    const requests = serve();
    render();
    await submit({ password: '' });
    expect(screen.getByText('Enter your password.')).toBeInTheDocument();
    expect(requests).toHaveLength(0);
  });

  it('shows a wrong password at the field, and forgets what was typed on closing', async () => {
    serve(() =>
      failure({
        status: 400,
        code: 'VALIDATION_FAILED',
        details: [{ field: 'currentPassword', code: 'PASSWORD_INCORRECT', message: 'x' }],
      }),
    );
    render();
    const { user, dialog } = await submit();
    const field = within(dialog).getByLabelText(/^Current password/);
    await waitFor(() => {
      expect(field).toHaveAccessibleDescription('The password is incorrect.');
    });
    expect(save).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    const again = await open();
    expect(within(again.dialog).getByLabelText(/^Current password/)).toHaveValue('');
    expect(screen.queryByText('The password is incorrect.')).not.toBeInTheDocument();
  });

  it('says when to try again after too many attempts', async () => {
    serve(() => failure({ status: 429, code: 'RATE_LIMITED', headers: { 'Retry-After': '7200' } }));
    render();
    const { dialog } = await submit();
    expect(
      await within(dialog).findByText('Please wait 2 hours before trying again.'),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Download' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('says why when refused', async () => {
    serve(() => failure({ status: 403, code: 'FORBIDDEN' }));
    render();
    const { dialog } = await submit();
    expect(
      await within(dialog).findByText('You do not have permission to do this.'),
    ).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
  });

  it('saves nothing when the download breaks off', async () => {
    serve(
      () =>
        new HttpResponse(
          new ReadableStream({
            start(controller) {
              controller.enqueue(new TextEncoder().encode('PK'));
              controller.error(new Error('broken'));
            },
          }),
          { headers: { 'Content-Type': 'application/zip' } },
        ),
    );
    render();
    const { dialog } = await submit();
    expect(await within(dialog).findByRole('alert')).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
  });
});
