import { focusManager, type QueryClient } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';

import { createQueryClient } from '@/app/query-client.ts';
import { sessionStore } from '@/api/session/session-store.ts';
import { apiRefusal } from '@/test/consultation-page.tsx';
import { draftPrintDocument, printDocument, servePrint } from '@/test/prescription-print.ts';
import { renderWithProviders } from '@/test/render.tsx';

import type { PageSplit } from './paginate.ts';
import type { useSheetPages as UseSheetPages } from './use-sheet-pages.ts';
import { PrescriptionPrintPage } from './PrescriptionPrintPage.tsx';

// jsdom has no layout, so the browser's measuring cannot be tried here (the end-to-end spec does it
// in Chromium): a test may say what was "measured".
const measured = vi.hoisted(() => ({ pages: undefined as PageSplit[] | undefined }));
vi.mock('./use-sheet-pages.ts', async (importOriginal) => {
  const real = await importOriginal<{ useSheetPages: typeof UseSheetPages }>();
  return {
    ...real,
    useSheetPages: (document: Parameters<typeof UseSheetPages>[0]) =>
      measured.pages ? { pages: measured.pages, measurer: null } : real.useSheetPages(document),
  };
});

const ID = 'en1';

function signIn() {
  sessionStore.set({
    status: 'signed-in',
    user: { id: 'me', email: 'me@example.com', fullName: 'Me' },
    memberships: [],
    activeTenantId: 'clinic-a',
    permissions: ['encounters.read'],
    platformRole: 'none',
    practitionerProfileId: null,
    membershipId: null,
  });
}

function renderPage(queryClient: QueryClient = appClient()) {
  return renderWithProviders(<PrescriptionPrintPage encounterId={ID} />, { queryClient });
}
/** The app's own query client: its retry rule is what a logged read must not follow. */
function appClient() {
  return createQueryClient({
    onForbidden: () => undefined,
    onClinicLost: () => undefined,
    onTenantMismatch: () => undefined,
  });
}

beforeEach(signIn);
afterEach(() => {
  measured.pages = undefined;
  sessionStore.set({ status: 'signed-out' });
  vi.restoreAllMocks();
});

describe('PrescriptionPrintPage: the print view (P10-52)', () => {
  it('reads the prescription once when it opens, and shows the sheet, Print and the way back', async () => {
    const asked = servePrint(ID);
    const { container } = renderPage();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Prescription' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Prescription sheet' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Print' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to the consultation' })).toHaveAttribute(
      'href',
      `/consultations/${ID}`,
    );
    expect(document.title).toBe('Prescription');
    expect(asked.reads).toBe(1);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('opens the browser’s print dialog when Print is pressed, and reads nothing more', async () => {
    const asked = servePrint(ID);
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Print' }));
    expect(print).toHaveBeenCalledTimes(1);
    expect(asked.reads).toBe(1);
  });

  it('says which paper to use and how many pages it prints on', async () => {
    servePrint(ID, () => HttpResponse.json({ data: printDocument({ paperSize: 'half_letter' }) }));
    const { unmount } = renderPage();
    expect(
      await screen.findByText('Prints on 1 page of half letter paper (5.5 × 8.5 in).'),
    ).toBeInTheDocument();
    unmount();
    servePrint(ID, () => HttpResponse.json({ data: printDocument({ paperSize: 'a4' }) }));
    renderPage();
    expect(await screen.findByText('Prints on 1 page of A4 paper.')).toBeInTheDocument();
  });

  it('says so when it needs more than one page, and shows every page', async () => {
    measured.pages = [
      { items: [0], notes: false },
      { items: [1], notes: true },
    ];
    servePrint(ID, () => HttpResponse.json({ data: printDocument({ paperSize: 'letter' }) }));
    renderPage();
    expect(
      await screen.findByText('Prints on 2 pages of letter paper (8.5 × 11 in).'),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('group', { name: /^Page \d of 2$/ })).toHaveLength(2);
  });

  it('tells the person that a draft prints marked as not valid', async () => {
    servePrint(ID, () => HttpResponse.json({ data: draftPrintDocument() }));
    renderPage();
    expect(
      await screen.findByText(
        'This is a preview of the saved prescription. It prints marked as not valid until the consultation is signed.',
      ),
    ).toBeInTheDocument();
    expect(screen.getAllByText('DRAFT – not a valid prescription').length).toBeGreaterThan(0);
  });

  it('does not read again on focus, and does not retry a failed read by itself', async () => {
    const asked = servePrint(ID);
    renderPage();
    await screen.findByRole('region', { name: 'Prescription sheet' });
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(asked.reads).toBe(1);
  });

  it('keeps nothing of the answer once the page is left', async () => {
    servePrint(ID);
    const queryClient = appClient();
    const { unmount } = renderPage(queryClient);
    await screen.findByRole('region', { name: 'Prescription sheet' });
    unmount();
    await waitFor(() => {
      expect(queryClient.getQueryCache().getAll()).toEqual([]);
    });
  });

  it('writes nothing to browser storage', async () => {
    servePrint(ID);
    renderPage();
    await screen.findByRole('region', { name: 'Prescription sheet' });
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });

  it.each([
    ['NOT_FOUND', 404, 'There is no prescription to print.'],
    ['VALIDATION_FAILED', 400, 'There is no prescription to print.'],
    ['CONFLICT', 409, 'This consultation was voided, so its prescription cannot be printed.'],
  ])('says so on %s, with the way back and no Print', async (code, status, words) => {
    const asked = servePrint(ID, () => apiRefusal({ status, code }));
    renderPage();
    expect(await screen.findByText(words)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Print' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Back to the consultation' })).toBeInTheDocument();
    expect(asked.reads).toBe(1);
  });

  it('shows a failed read with its request id, and reads again only on Try again', async () => {
    let fail = true;
    const asked = servePrint(ID, () =>
      fail
        ? apiRefusal({ status: 500, code: 'INTERNAL_ERROR' })
        : HttpResponse.json({ data: printDocument() }),
    );
    const user = userEvent.setup();
    renderPage();
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText(/req-1/)).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(asked.reads).toBe(1);
    fail = false;
    await user.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('region', { name: 'Prescription sheet' })).toBeInTheDocument();
    expect(asked.reads).toBe(2);
  });
});
