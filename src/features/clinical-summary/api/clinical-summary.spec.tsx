import type { QueryClient } from '@tanstack/react-query';
import { focusManager, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createQueryClient } from '@/app/query-client.ts';
import { sessionStore } from '@/api/session/session-store.ts';
import { server } from '@/test/msw/server.ts';

import {
  useChangeEntryStatus,
  useClinicalSummary,
  useConfirmNoKnownAllergies,
  useRecordEntry,
} from './clinical-summary.ts';

const API = 'http://localhost:3000/api/v1';
const PATIENT = 'p1';

function signInTo(activeTenantId: string) {
  sessionStore.set({
    status: 'signed-in',
    user: { id: 'u', email: 'a@b.test', fullName: 'A' },
    memberships: [],
    activeTenantId,
    permissions: ['encounters.read', 'encounters.intake', 'encounters.document'],
    platformRole: 'none',
    practitionerProfileId: null,
    membershipId: null,
  });
}
const appClient = () =>
  createQueryClient({
    onForbidden: () => undefined,
    onClinicLost: () => undefined,
    onTenantMismatch: () => undefined,
  });
const wrapperFor = (client: QueryClient) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };

const summary = (over: Record<string, unknown> = {}) => ({
  patientId: PATIENT,
  allergyState: 'not_assessed',
  noKnownAllergiesAt: null,
  allergies: [],
  conditions: [],
  medications: [],
  history: [],
  ...over,
});

/** The summary, every read kept (each one is written to the clinic's audit log). */
function serveSummary(answer: () => Response = () => HttpResponse.json({ data: summary() })) {
  const reads: URL[] = [];
  server.use(
    http.get(`${API}/patients/${PATIENT}/clinical-summary`, ({ request }) => {
      reads.push(new URL(request.url));
      return answer();
    }),
  );
  return reads;
}

interface Sent {
  path: string;
  body: unknown;
  key: string | null;
  tenant: string | null;
}
/** Every write to the patient's summary, answered with an entry. */
function serveWrites() {
  const sent: Sent[] = [];
  server.use(
    http.post(`${API}/patients/${PATIENT}/*`, async ({ request }) => {
      const text = await request.text();
      sent.push({
        path: new URL(request.url).pathname.replace(`/api/v1/patients/${PATIENT}`, ''),
        body: text === '' ? undefined : JSON.parse(text),
        key: request.headers.get('idempotency-key'),
        tenant: request.headers.get('x-expected-tenant-id'),
      });
      return HttpResponse.json({ data: { id: 'e1', version: 2 } }, { status: 201 });
    }),
  );
  return sent;
}

beforeEach(() => {
  signInTo('clinic-a');
});
afterEach(() => {
  focusManager.setFocused(undefined);
  sessionStore.set({ status: 'signed-out' });
});

describe('useClinicalSummary (every read is logged by the server)', () => {
  it('reads once, keyed by clinic, patient and whether entries in error are shown', async () => {
    const reads = serveSummary();
    const client = appClient();
    const { result } = renderHook(() => useClinicalSummary({ patientId: PATIENT }), {
      wrapper: wrapperFor(client),
    });
    await waitFor(() => {
      expect(result.current.data?.allergyState).toBe('not_assessed');
    });
    expect(reads).toHaveLength(1);
    expect(reads[0]?.search).toBe('');
    expect(client.getQueryCache().getAll()[0]?.queryKey).toEqual([
      'clinic-a',
      'clinical-summary',
      PATIENT,
      { includeEnteredInError: false },
    ]);
  });

  it('asks for the entries in error only when they are shown', async () => {
    const reads = serveSummary();
    const { result } = renderHook(
      () => useClinicalSummary({ patientId: PATIENT, includeEnteredInError: true }),
      { wrapper: wrapperFor(appClient()) },
    );
    await waitFor(() => {
      expect(result.current.data).toBeDefined();
    });
    expect(reads[0]?.searchParams.get('includeEnteredInError')).toBe('true');
  });

  it('is not read again on focus or by a second screen, nor retried after a failure, nor kept', async () => {
    const reads = serveSummary();
    const client = appClient();
    const wrapper = wrapperFor(client);
    const first = renderHook(() => useClinicalSummary({ patientId: PATIENT }), { wrapper });
    await waitFor(() => {
      expect(first.result.current.data).toBeDefined();
    });
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    const second = renderHook(() => useClinicalSummary({ patientId: PATIENT }), { wrapper });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(reads).toHaveLength(1);
    first.unmount();
    second.unmount();
    await waitFor(() => {
      expect(client.getQueryCache().getAll()).toHaveLength(0);
    });
  });

  it('is not retried by itself after a server error (the read may not have been logged)', async () => {
    const reads = serveSummary(() =>
      HttpResponse.json(
        { error: { status: 500, code: 'INTERNAL_ERROR', message: 'x', requestId: 'r' } },
        { status: 500 },
      ),
    );
    const { result } = renderHook(() => useClinicalSummary({ patientId: PATIENT }), {
      wrapper: wrapperFor(appClient()),
    });
    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });
    expect(reads).toHaveLength(1);
  });

  it('keeps showing the patient’s summary while it is read with the entries in error', async () => {
    serveSummary();
    const { result, rerender } = renderHook(
      ({ includeEnteredInError }: { includeEnteredInError: boolean }) =>
        useClinicalSummary({ patientId: PATIENT, includeEnteredInError }),
      { wrapper: wrapperFor(appClient()), initialProps: { includeEnteredInError: false } },
    );
    await waitFor(() => {
      expect(result.current.data).toBeDefined();
    });
    rerender({ includeEnteredInError: true });
    expect(result.current.data?.patientId).toBe(PATIENT);
    expect(result.current.isPlaceholderData).toBe(true);
    await waitFor(() => {
      expect(result.current.isPlaceholderData).toBe(false);
    });
  });

  it('asks nothing when not enabled (no clinical role, or a section not open yet)', async () => {
    const reads = serveSummary();
    renderHook(() => useClinicalSummary({ patientId: PATIENT, enabled: false }), {
      wrapper: wrapperFor(appClient()),
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(reads).toEqual([]);
  });

  it('never shows another clinic’s summary after a switch, and asks that clinic itself', async () => {
    const reads = serveSummary();
    const { result } = renderHook(() => useClinicalSummary({ patientId: PATIENT }), {
      wrapper: wrapperFor(appClient()),
    });
    await waitFor(() => {
      expect(result.current.data).toBeDefined();
    });
    act(() => {
      signInTo('clinic-b');
    });
    expect(result.current.data).toBeUndefined();
    await waitFor(() => {
      expect(reads).toHaveLength(2);
    });
  });
});

describe('the summary writes: each followed by exactly one read', () => {
  function setUp() {
    const reads = serveSummary();
    const sent = serveWrites();
    const { result } = renderHook(
      () => ({
        summary: useClinicalSummary({ patientId: PATIENT }),
        record: useRecordEntry(),
        noKnown: useConfirmNoKnownAllergies(),
        change: useChangeEntryStatus(),
      }),
      { wrapper: wrapperFor(appClient()) },
    );
    return { reads, sent, result };
  }
  const where = { patientId: PATIENT, tenantId: 'clinic-a' };

  it.each([
    ['allergies', '/allergies', { substance: 'Penicillin', category: 'medication' }],
    ['conditions', '/conditions', { description: 'Asthma' }],
    ['medications', '/medications', { genericName: 'Metformin', startedOn: '2018-03' }],
    [
      'history',
      '/history-entries',
      { category: 'family', description: 'Diabetes', relative: 'Mother' },
    ],
  ] as const)('records %s with its key in the opened clinic', async (section, path, body) => {
    const { reads, sent, result } = setUp();
    await waitFor(() => {
      expect(result.current.summary.data).toBeDefined();
    });
    await act(() =>
      result.current.record.mutateAsync({
        ...where,
        idempotencyKey: 'key-1',
        entry: { section, body } as never,
      }),
    );
    expect(sent).toEqual([{ path, body, key: 'key-1', tenant: 'clinic-a' }]);
    await waitFor(() => {
      expect(reads).toHaveLength(2);
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(reads).toHaveLength(2);
  });

  it('confirms "no known allergies" with no body, then reads again', async () => {
    const { reads, sent, result } = setUp();
    await waitFor(() => {
      expect(result.current.summary.data).toBeDefined();
    });
    await act(() => result.current.noKnown.mutateAsync(where));
    expect(sent).toEqual([
      { path: '/allergies/no-known', body: undefined, key: null, tenant: 'clinic-a' },
    ]);
    await waitFor(() => {
      expect(reads).toHaveLength(2);
    });
  });

  it.each([
    [
      { kind: 'inactivate', entryId: 'a1', version: 3, reason: 'Outgrown' },
      '/allergies/a1/inactivate',
      { version: 3, reason: 'Outgrown' },
    ],
    [
      { kind: 'resolve', entryId: 'c1', version: 2, resolvedOn: '2024' },
      '/conditions/c1/resolve',
      { version: 2, resolvedOn: '2024' },
    ],
    [{ kind: 'resolve', entryId: 'c1', version: 2 }, '/conditions/c1/resolve', { version: 2 }],
    [
      { kind: 'stop', entryId: 'm1', version: 1, stoppedOn: '2025-06' },
      '/medications/m1/stop',
      { version: 1, stoppedOn: '2025-06' },
    ],
    [
      {
        kind: 'entered-in-error',
        section: 'history',
        entryId: 'h1',
        version: 4,
        reason: 'Wrong patient',
      },
      '/history-entries/h1/entered-in-error',
      { version: 4, reason: 'Wrong patient' },
    ],
    [
      { kind: 'entered-in-error', section: 'allergies', entryId: 'a1', version: 1, reason: 'Typo' },
      '/allergies/a1/entered-in-error',
      { version: 1, reason: 'Typo' },
    ],
  ] as const)('changes a status with the version: %o', async (change, path, body) => {
    const { reads, sent, result } = setUp();
    await waitFor(() => {
      expect(result.current.summary.data).toBeDefined();
    });
    await act(() => result.current.change.mutateAsync({ ...where, change }));
    expect(sent).toEqual([{ path, body, key: null, tenant: 'clinic-a' }]);
    await waitFor(() => {
      expect(reads).toHaveLength(2);
    });
  });
});
