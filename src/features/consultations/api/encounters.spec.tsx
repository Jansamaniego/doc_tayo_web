import type { QueryClient } from '@tanstack/react-query';
import { focusManager, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createQueryClient } from '@/app/query-client.ts';
import { sessionStore } from '@/api/session/session-store.ts';
import { encounterAnswer, prescriptionAnswer } from '@/test/encounters.ts';
import { server } from '@/test/msw/server.ts';

import {
  useAddAmendment,
  useAddDiagnosis,
  useChangeDiagnosis,
  useEncounter,
  useEncounterList,
  usePatientEncounters,
  useRecordVitalSigns,
  useRemoveDiagnosis,
  useRemovePrescription,
  useRemoveVitalSigns,
  useSaveEncounter,
  useSavePrescription,
  useSignEncounter,
  useVoidEncounter,
} from './encounters.ts';

const API = 'http://localhost:3000/api/v1';
const ID = 'en1';

function signInTo(activeTenantId: string) {
  sessionStore.set({
    status: 'signed-in',
    user: { id: 'u', email: 'a@b.test', fullName: 'A' },
    memberships: [],
    activeTenantId,
    permissions: ['encounters.read'],
    platformRole: 'none',
    practitionerProfileId: null,
    membershipId: null,
  });
}

/** The app's own query client: its retry rule is what a record read must not follow. */
function appClient() {
  return createQueryClient({
    onForbidden: () => undefined,
    onClinicLost: () => undefined,
    onTenantMismatch: () => undefined,
  });
}
const wrapperFor = (client: QueryClient) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };

/** Counts the reads of one record (each is written to the clinic's audit log). */
function serveRecord(
  answer: () => Response = () => HttpResponse.json({ data: encounterAnswer({ id: ID }) }),
) {
  let reads = 0;
  server.use(
    http.get(`${API}/encounters/${ID}`, () => {
      reads += 1;
      return answer();
    }),
  );
  return () => reads;
}

beforeEach(() => {
  signInTo('clinic-a');
});
afterEach(() => {
  focusManager.setFocused(undefined);
  sessionStore.set({ status: 'signed-out' });
});

describe('useEncounter (every read is logged by the server)', () => {
  it('reads the record once, keyed by clinic and id', async () => {
    const reads = serveRecord();
    const client = appClient();
    const { result } = renderHook(() => useEncounter(ID), { wrapper: wrapperFor(client) });
    await waitFor(() => {
      expect(result.current.data?.id).toBe(ID);
    });
    expect(reads()).toBe(1);
    expect(client.getQueryCache().getAll()[0]?.queryKey).toEqual([
      'clinic-a',
      'encounters',
      'detail',
      ID,
    ]);
  });

  it('is not read again when the window regains focus, or by a second screen showing it', async () => {
    const reads = serveRecord();
    const client = appClient();
    const wrapper = wrapperFor(client);
    const first = renderHook(() => useEncounter(ID), { wrapper });
    await waitFor(() => {
      expect(first.result.current.data).toBeDefined();
    });
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    renderHook(() => useEncounter(ID), { wrapper });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(reads()).toBe(1);
  });

  it('is not retried after a server error: the person presses Try again', async () => {
    const reads = serveRecord(() =>
      HttpResponse.json(
        { error: { status: 500, code: 'INTERNAL_ERROR', message: 'No', requestId: 'r' } },
        { status: 500 },
      ),
    );
    const { result } = renderHook(() => useEncounter(ID), { wrapper: wrapperFor(appClient()) });
    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });
    expect(reads()).toBe(1);
  });

  it('keeps nothing once no screen shows it', async () => {
    serveRecord();
    const client = appClient();
    const { result, unmount } = renderHook(() => useEncounter(ID), {
      wrapper: wrapperFor(client),
    });
    await waitFor(() => {
      expect(result.current.data).toBeDefined();
    });
    unmount();
    await waitFor(() => {
      expect(client.getQueryCache().getAll()).toHaveLength(0);
    });
  });

  it('never shows the other clinic’s record after a switch, and asks that clinic itself', async () => {
    const reads = serveRecord();
    const { result } = renderHook(() => useEncounter(ID), { wrapper: wrapperFor(appClient()) });
    await waitFor(() => {
      expect(result.current.data).toBeDefined();
    });
    act(() => {
      signInTo('clinic-b');
    });
    expect(result.current.data).toBeUndefined();
    await waitFor(() => {
      expect(reads()).toBe(2);
    });
  });
});

describe('useSaveEncounter', () => {
  it('sends the version and the changes in the opened clinic, and the answer replaces the record without another read', async () => {
    const reads = serveRecord();
    const sent: { body: unknown; tenant: string | null }[] = [];
    server.use(
      http.patch(`${API}/encounters/${ID}`, async ({ request }) => {
        sent.push({
          body: await request.json(),
          tenant: request.headers.get('x-expected-tenant-id'),
        });
        return HttpResponse.json({
          data: encounterAnswer({ id: ID, version: 2, chiefComplaint: 'Cough' }),
        });
      }),
    );
    const client = appClient();
    const { result } = renderHook(() => ({ record: useEncounter(ID), save: useSaveEncounter() }), {
      wrapper: wrapperFor(client),
    });
    await waitFor(() => {
      expect(result.current.record.data).toBeDefined();
    });
    await act(() =>
      result.current.save.mutateAsync({
        encounterId: ID,
        tenantId: 'clinic-a',
        version: 1,
        changes: { chiefComplaint: 'Cough' },
      }),
    );
    expect(sent).toEqual([{ body: { version: 1, chiefComplaint: 'Cough' }, tenant: 'clinic-a' }]);
    expect(result.current.record.data).toMatchObject({ version: 2, chiefComplaint: 'Cough' });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(reads()).toBe(1);
  });
});

describe('the vital signs writes', () => {
  it('records a set with its key in the opened clinic; the answer replaces the record without another read', async () => {
    const reads = serveRecord();
    const sent: { body: unknown; key: string | null; tenant: string | null }[] = [];
    server.use(
      http.post(`${API}/encounters/${ID}/vital-signs`, async ({ request }) => {
        sent.push({
          body: await request.json(),
          key: request.headers.get('idempotency-key'),
          tenant: request.headers.get('x-expected-tenant-id'),
        });
        return HttpResponse.json(
          { data: encounterAnswer({ id: ID, version: 2 }) },
          { status: 201 },
        );
      }),
    );
    const { result } = renderHook(
      () => ({ record: useEncounter(ID), add: useRecordVitalSigns() }),
      { wrapper: wrapperFor(appClient()) },
    );
    await waitFor(() => {
      expect(result.current.record.data).toBeDefined();
    });
    await act(() =>
      result.current.add.mutateAsync({
        encounterId: ID,
        tenantId: 'clinic-a',
        idempotencyKey: 'key-1',
        body: { heartRateBpm: 72 },
      }),
    );
    expect(sent).toEqual([{ body: { heartRateBpm: 72 }, key: 'key-1', tenant: 'clinic-a' }]);
    await waitFor(() => {
      expect(result.current.record.data?.version).toBe(2);
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(reads()).toBe(1);
  });

  it('removes a set in the opened clinic; the answer replaces the record', async () => {
    serveRecord();
    const removed: (string | null)[] = [];
    server.use(
      http.delete(`${API}/encounters/${ID}/vital-signs/v1`, ({ request }) => {
        removed.push(request.headers.get('x-expected-tenant-id'));
        return HttpResponse.json({ data: encounterAnswer({ id: ID, version: 3 }) });
      }),
    );
    const { result } = renderHook(
      () => ({ record: useEncounter(ID), remove: useRemoveVitalSigns() }),
      { wrapper: wrapperFor(appClient()) },
    );
    await waitFor(() => {
      expect(result.current.record.data).toBeDefined();
    });
    await act(() =>
      result.current.remove.mutateAsync({
        encounterId: ID,
        tenantId: 'clinic-a',
        vitalSignsId: 'v1',
      }),
    );
    expect(removed).toEqual(['clinic-a']);
    await waitFor(() => {
      expect(result.current.record.data?.version).toBe(3);
    });
  });
});

describe('the diagnosis writes', () => {
  it('adds, changes and removes in the opened clinic; each answer replaces the record', async () => {
    const reads = serveRecord();
    const sent: { method: string; path: string; body: unknown; tenant: string | null }[] = [];
    let version = 1;
    const reply = async (request: Request) => {
      version += 1;
      sent.push({
        method: request.method,
        path: new URL(request.url).pathname,
        body: request.method === 'DELETE' ? undefined : await request.json(),
        tenant: request.headers.get('x-expected-tenant-id'),
      });
      return HttpResponse.json({ data: encounterAnswer({ id: ID, version }) });
    };
    server.use(
      http.post(`${API}/encounters/${ID}/diagnoses`, ({ request }) => reply(request)),
      http.patch(`${API}/encounters/${ID}/diagnoses/d1`, ({ request }) => reply(request)),
      http.delete(`${API}/encounters/${ID}/diagnoses/d1`, ({ request }) => reply(request)),
    );
    const { result } = renderHook(
      () => ({
        record: useEncounter(ID),
        add: useAddDiagnosis(),
        change: useChangeDiagnosis(),
        remove: useRemoveDiagnosis(),
      }),
      { wrapper: wrapperFor(appClient()) },
    );
    await waitFor(() => {
      expect(result.current.record.data).toBeDefined();
    });
    const where = { encounterId: ID, tenantId: 'clinic-a' };
    await act(() =>
      result.current.add.mutateAsync({
        ...where,
        body: { description: 'Cough', isPrimary: false },
      }),
    );
    await waitFor(() => {
      expect(result.current.record.data?.version).toBe(2);
    });
    await act(() =>
      result.current.change.mutateAsync({ ...where, diagnosisId: 'd1', body: { isPrimary: true } }),
    );
    await waitFor(() => {
      expect(result.current.record.data?.version).toBe(3);
    });
    await act(() => result.current.remove.mutateAsync({ ...where, diagnosisId: 'd1' }));
    await waitFor(() => {
      expect(result.current.record.data?.version).toBe(4);
    });
    const path = `/api/v1/encounters/${ID}/diagnoses`;
    expect(sent).toEqual([
      {
        method: 'POST',
        path,
        body: { description: 'Cough', isPrimary: false },
        tenant: 'clinic-a',
      },
      { method: 'PATCH', path: `${path}/d1`, body: { isPrimary: true }, tenant: 'clinic-a' },
      { method: 'DELETE', path: `${path}/d1`, body: undefined, tenant: 'clinic-a' },
    ]);
    expect(reads()).toBe(1);
  });
});

describe('signing, voiding and amending', () => {
  it('signs and voids with the version, amends with a key; answers replace the record and the lists are asked again', async () => {
    const reads = serveRecord();
    const sent: { path: string; body: unknown; key: string | null; tenant: string | null }[] = [];
    let version = 1;
    const reply = async (request: Request) => {
      version += 1;
      sent.push({
        path: new URL(request.url).pathname.replace(`/api/v1/encounters/${ID}`, ''),
        body: await request.json(),
        key: request.headers.get('idempotency-key'),
        tenant: request.headers.get('x-expected-tenant-id'),
      });
      return HttpResponse.json({ data: encounterAnswer({ id: ID, version }) });
    };
    server.use(
      http.post(`${API}/encounters/${ID}/sign`, ({ request }) => reply(request)),
      http.post(`${API}/encounters/${ID}/void`, ({ request }) => reply(request)),
      http.post(`${API}/encounters/${ID}/amendments`, ({ request }) => reply(request)),
    );
    const client = appClient();
    // A day view and an appointment's consultation, as other screens keep them.
    client.setQueryData(['clinic-a', 'appointments', 'day', {}], []);
    client.setQueryData(['clinic-a', 'encounters', 'list', {}], []);
    const { result } = renderHook(
      () => ({
        record: useEncounter(ID),
        sign: useSignEncounter(),
        void: useVoidEncounter(),
        amend: useAddAmendment(),
      }),
      { wrapper: wrapperFor(client) },
    );
    await waitFor(() => {
      expect(result.current.record.data).toBeDefined();
    });
    const where = { encounterId: ID, tenantId: 'clinic-a' };
    await act(() => result.current.sign.mutateAsync({ ...where, version: 1 }));
    await waitFor(() => {
      expect(result.current.record.data?.version).toBe(2);
    });
    expect(client.getQueryState(['clinic-a', 'appointments', 'day', {}])?.isInvalidated).toBe(true);
    expect(client.getQueryState(['clinic-a', 'encounters', 'list', {}])?.isInvalidated).toBe(true);
    await act(() => result.current.void.mutateAsync({ ...where, version: 2, reason: 'Wrong' }));
    await act(() =>
      result.current.amend.mutateAsync({
        ...where,
        idempotencyKey: 'key-1',
        body: { text: 'Sore throat.', reason: 'History' },
      }),
    );
    await waitFor(() => {
      expect(result.current.record.data?.version).toBe(4);
    });
    expect(sent).toEqual([
      { path: '/sign', body: { version: 1 }, key: null, tenant: 'clinic-a' },
      { path: '/void', body: { version: 2, reason: 'Wrong' }, key: null, tenant: 'clinic-a' },
      {
        path: '/amendments',
        body: { text: 'Sore throat.', reason: 'History' },
        key: 'key-1',
        tenant: 'clinic-a',
      },
    ]);
    expect(reads()).toBe(1);
  });
});

describe('the lists', () => {
  const page = (data: unknown[]) => ({
    data,
    meta: { page: 1, pageSize: 20, totalItems: data.length, totalPages: 1 },
  });

  it('asks for an appointment’s consultation', async () => {
    const requests: URL[] = [];
    server.use(
      http.get(`${API}/encounters`, ({ request }) => {
        requests.push(new URL(request.url));
        return HttpResponse.json(page([]));
      }),
    );
    const { result } = renderHook(() => useEncounterList({ appointmentId: 'ap1' }), {
      wrapper: wrapperFor(appClient()),
    });
    await waitFor(() => {
      expect(result.current.data?.data).toEqual([]);
    });
    expect(Object.fromEntries(requests[0]?.searchParams ?? [])).toEqual({ appointmentId: 'ap1' });
  });

  it('asks for a page of a practitioner’s drafts, and says how many there are', async () => {
    const requests: URL[] = [];
    server.use(
      http.get(`${API}/encounters`, ({ request }) => {
        requests.push(new URL(request.url));
        return HttpResponse.json(page([]));
      }),
    );
    const { result } = renderHook(
      () =>
        useEncounterList({
          practitionerMembershipId: 'm1',
          status: 'draft',
          page: 2,
          pageSize: 20,
        }),
      { wrapper: wrapperFor(appClient()) },
    );
    await waitFor(() => {
      expect(result.current.data?.meta).toMatchObject({ totalItems: 0 });
    });
    expect(Object.fromEntries(requests[0]?.searchParams ?? [])).toEqual({
      practitionerMembershipId: 'm1',
      status: 'draft',
      page: '2',
      pageSize: '20',
    });
  });

  it('asks for every practitioner’s signed ones with the status alone', async () => {
    const requests: URL[] = [];
    server.use(
      http.get(`${API}/encounters`, ({ request }) => {
        requests.push(new URL(request.url));
        return HttpResponse.json(page([]));
      }),
    );
    const { result } = renderHook(() => useEncounterList({ status: 'finalized' }), {
      wrapper: wrapperFor(appClient()),
    });
    await waitFor(() => {
      expect(result.current.data).toBeDefined();
    });
    expect(Object.fromEntries(requests[0]?.searchParams ?? [])).toEqual({ status: 'finalized' });
  });

  it('asks for nothing without a filter (the API requires one)', () => {
    // An unexpected request fails the test.
    const { result } = renderHook(() => useEncounterList({}), {
      wrapper: wrapperFor(appClient()),
    });
    expect(result.current.fetchStatus).toBe('idle');
  });

  it('reads a patient’s history only when asked, with the page and voided ones', async () => {
    const requests: URL[] = [];
    server.use(
      http.get(`${API}/patients/p1/encounters`, ({ request }) => {
        requests.push(new URL(request.url));
        return HttpResponse.json(page([]));
      }),
    );
    const { result, rerender } = renderHook(
      ({ enabled }: { enabled: boolean }) =>
        usePatientEncounters({
          patientId: 'p1',
          page: 2,
          pageSize: 20,
          includeVoided: true,
          enabled,
        }),
      { wrapper: wrapperFor(appClient()), initialProps: { enabled: false } },
    );
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(requests).toEqual([]);
    rerender({ enabled: true });
    await waitFor(() => {
      expect(result.current.data).toBeDefined();
    });
    expect(Object.fromEntries(requests[0]?.searchParams ?? [])).toEqual({
      page: '2',
      pageSize: '20',
      includeVoided: 'true',
    });
  });
});

describe('the prescription writes', () => {
  it('saves the whole list and removes it in the opened clinic; each answer replaces the record', async () => {
    const reads = serveRecord();
    const sent: { method: string; body: unknown; tenant: string | null }[] = [];
    server.use(
      http.put(`${API}/encounters/${ID}/prescription`, async ({ request }) => {
        sent.push({
          method: 'PUT',
          body: await request.json(),
          tenant: request.headers.get('x-expected-tenant-id'),
        });
        return HttpResponse.json({
          data: encounterAnswer({ id: ID, version: 2, prescription: prescriptionAnswer() }),
        });
      }),
      http.delete(`${API}/encounters/${ID}/prescription`, ({ request }) => {
        sent.push({
          method: 'DELETE',
          body: undefined,
          tenant: request.headers.get('x-expected-tenant-id'),
        });
        return HttpResponse.json({ data: encounterAnswer({ id: ID, version: 3 }) });
      }),
    );
    const { result } = renderHook(
      () => ({
        record: useEncounter(ID),
        save: useSavePrescription(),
        remove: useRemovePrescription(),
      }),
      { wrapper: wrapperFor(appClient()) },
    );
    await waitFor(() => {
      expect(result.current.record.data).toBeDefined();
    });
    const where = { encounterId: ID, tenantId: 'clinic-a' };
    const body = {
      items: [{ genericName: 'Amoxicillin', instructions: 'One capsule three times a day' }],
      notes: 'Back in a week',
    };
    await act(() => result.current.save.mutateAsync({ ...where, body }));
    await waitFor(() => {
      expect(result.current.record.data?.prescription?.items).toHaveLength(1);
    });
    expect(result.current.record.data?.version).toBe(2);
    await act(() => result.current.remove.mutateAsync(where));
    await waitFor(() => {
      expect(result.current.record.data?.version).toBe(3);
    });
    expect(result.current.record.data?.prescription).toBeNull();
    expect(sent).toEqual([
      { method: 'PUT', body, tenant: 'clinic-a' },
      { method: 'DELETE', body: undefined, tenant: 'clinic-a' },
    ]);
    expect(reads()).toBe(1);
  });
});
