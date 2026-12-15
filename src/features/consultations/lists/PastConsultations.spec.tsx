import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';

import { sessionStore } from '@/api/session/session-store.ts';
import {
  API,
  apiRefusal,
  renderConsultationPage,
  serveConsultation,
  signInWith,
} from '@/test/consultation-page.tsx';
import { currentRow, historyRow, serveHistory } from '@/test/past-consultations.ts';
import { server } from '@/test/msw/server.ts';
import { renderWithProviders } from '@/test/render.tsx';

import { PastConsultations } from './PastConsultations.tsx';

const section = () => within(screen.getByRole('region', { name: 'Past consultations' }));
const show = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: 'Show past consultations' }));
const entries = async () =>
  within(await screen.findByRole('list', { name: 'Past consultations' })).getAllByRole('listitem');

beforeEach(() => {
  signInWith();
});
afterEach(() => {
  sessionStore.set({ status: 'signed-out' });
});

describe('PastConsultations (on the consultation page, read only when asked)', () => {
  it('asks for no history until Show past consultations is pressed', async () => {
    serveConsultation();
    const requests = serveHistory();
    const user = userEvent.setup();
    const { container } = renderConsultationPage();
    await screen.findByRole('button', { name: 'Show past consultations' });
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(requests).toEqual([]);
    await show(user);
    await entries();
    expect(requests).toHaveLength(1);
    expect(Object.fromEntries(requests[0]?.searchParams ?? [])).toEqual({
      page: '1',
      pageSize: '5',
    });
    expect(await axe(container)).toHaveNoViolations();
  });

  it('lists each visit, naming the open one without anything to open', async () => {
    serveConsultation();
    serveHistory();
    const user = userEvent.setup();
    renderConsultationPage();
    await screen.findByText('Main');
    await show(user);
    const [current, past] = (await entries()) as [HTMLElement, HTMLElement];
    expect(current).toHaveTextContent(/^This consultation$/);
    expect(within(current).queryByRole('button')).toBeNull();
    expect(past).toHaveTextContent('Tue, Nov 3, 2026, 9:05 AM');
    expect(past).toHaveTextContent('Dr. Ben Lim');
    expect(past).toHaveTextContent('Signed');
    expect(past).toHaveTextContent('Sore throat');
    expect(past).toHaveTextContent('Acute pharyngitis (J02.9), primary');
    expect(past).toHaveTextContent('1 amendment');
    expect(
      within(past).getByRole('button', {
        name: 'View the consultation of Tue, Nov 3, 2026, 9:05 AM',
      }),
    ).toBeInTheDocument();
    // Nothing here leaves the page.
    expect(section().queryByRole('link')).toBeNull();
  });

  it('says when there are none besides this one', async () => {
    serveConsultation();
    serveHistory({ rows: [currentRow()] });
    const user = userEvent.setup();
    renderConsultationPage();
    await screen.findByText('Main');
    await show(user);
    expect(await screen.findByText('No past consultations')).toBeInTheDocument();
    expect(section().queryByText('This consultation')).toBeNull();
  });

  it('shows five a page', async () => {
    serveConsultation();
    const requests = serveHistory({ total: 12 });
    const user = userEvent.setup();
    renderConsultationPage();
    await screen.findByText('Main');
    await show(user);
    await entries();
    await user.click(section().getByRole('button', { name: 'Next' }));
    await waitFor(() => {
      expect(requests.at(-1)?.searchParams.get('page')).toBe('2');
    });
    expect(requests.at(-1)?.searchParams.get('pageSize')).toBe('5');
  });

  it('hides and shows again without reading again', async () => {
    serveConsultation();
    const requests = serveHistory();
    const user = userEvent.setup();
    renderConsultationPage();
    await screen.findByText('Main');
    await show(user);
    await entries();
    await user.click(screen.getByRole('button', { name: 'Hide past consultations' }));
    expect(screen.queryByRole('list', { name: 'Past consultations' })).toBeNull();
    await show(user);
    await entries();
    expect(requests).toHaveLength(1);
  });

  it('waits for Try again after a failed read', async () => {
    serveConsultation();
    serveHistory();
    let reads = 0;
    server.use(
      http.get(`${API}/patients/p1/encounters`, () => {
        reads += 1;
        if (reads === 1) return apiRefusal({ status: 500, code: 'INTERNAL_ERROR' });
        return HttpResponse.json({
          data: [historyRow()],
          meta: { page: 1, pageSize: 5, totalItems: 1, totalPages: 1 },
        });
      }),
    );
    const user = userEvent.setup();
    renderConsultationPage();
    await screen.findByText('Main');
    await show(user);
    const retry = await screen.findByRole('button', { name: 'Try again' });
    expect(reads).toBe(1);
    await user.click(retry);
    await entries();
    expect(reads).toBe(2);
  });

  it('is not there without encounters.read', () => {
    signInWith(['patients.read']);
    const { container } = renderWithProviders(
      <PastConsultations patientId="p1" encounterId="en1" />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
