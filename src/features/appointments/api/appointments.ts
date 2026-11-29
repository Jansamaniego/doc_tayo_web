import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getApiClient, requestHeaders } from '@/api/client.ts';
import { networkError } from '@/api/errors.ts';
import type { components } from '@/api/schema';
import { useActiveTenantId } from '@/api/session/session-store.ts';

export type Appointment = components['schemas']['AppointmentResponse'];

export interface DayFilters {
  /** `''` while none is chosen (nothing is asked). */
  branchId: string;
  /** `YYYY-MM-DD` in the branch's zone, or `''` while unknown (nothing is asked). */
  date: string;
  practitionerMembershipId?: string | undefined;
  /** Comma-separated statuses, as the API takes them; left out for every status. */
  status?: string | undefined;
}

/** The most the API gives in one page. */
const PAGE_SIZE = 100;
const REFRESH_MILLISECONDS = 60_000;

/** Which appointments of a branch: one day, or a range of days. */
type ListQuery = Pick<DayFilters, 'branchId' | 'practitionerMembershipId' | 'status'> &
  ({ date: string } | { from: string; to: string });

async function fetchEveryPage({
  practitionerMembershipId,
  status,
  ...wanted
}: ListQuery): Promise<Appointment[]> {
  const appointments: Appointment[] = [];
  for (let page = 1; ; page += 1) {
    const result = await getApiClient().GET('/api/v1/appointments', {
      params: {
        query: {
          ...wanted,
          ...(practitionerMembershipId && { practitionerMembershipId }),
          ...(status && { status }),
          page,
          pageSize: PAGE_SIZE,
        },
      },
    });
    if (!result.data) throw networkError(new Error('Empty answer.'));
    appointments.push(...result.data.data);
    if (page >= result.data.meta.totalPages) return appointments;
  }
}

/**
 * One branch's day, read whole and in the API's order, by start time
 * (plans/09-appointments.md, P9-3).
 */
export function useDayAppointments(filters: DayFilters) {
  const tenantId = useActiveTenantId();
  return useQuery({
    queryKey: [tenantId, 'appointments', 'day', filters],
    enabled: tenantId !== null && filters.branchId !== '' && filters.date !== '',
    // The API marks appointments as never cached: nothing is kept once no screen shows it.
    gcTime: 0,
    // The front desk shares one day and the API sends no live updates (P9-4). React Query skips the
    // interval while the window is hidden and reads again when it comes back.
    refetchInterval: REFRESH_MILLISECONDS,
    refetchOnWindowFocus: 'always',
    queryFn: () => fetchEveryPage(filters),
  });
}

export interface WeekFilters {
  branchId: string;
  /** The first and last day, both included, in the branch's zone. */
  from: string;
  to: string;
  practitionerMembershipId?: string | undefined;
  status?: string | undefined;
}

/** A range of days of one branch, every page read before any of it is shown. */
export function useWeekAppointments(filters: WeekFilters) {
  const tenantId = useActiveTenantId();
  return useQuery({
    queryKey: [tenantId, 'appointments', 'week', filters],
    enabled: tenantId !== null,
    gcTime: 0,
    queryFn: () => fetchEveryPage(filters),
  });
}

/** A patient's appointments at every branch, newest start first, one page at a time. */
export function usePatientAppointments({
  patientId,
  status,
  page,
  pageSize,
}: {
  patientId: string;
  /** Left out for every status. */
  status: string | undefined;
  page: number;
  pageSize: number;
}) {
  const tenantId = useActiveTenantId();
  return useQuery({
    queryKey: [tenantId, 'appointments', 'patient', patientId, { status, page, pageSize }],
    enabled: tenantId !== null,
    gcTime: 0,
    queryFn: async () => {
      const result = await getApiClient().GET('/api/v1/patients/{patientId}/appointments', {
        params: {
          path: { patientId },
          query: { ...(status && { status }), page, pageSize },
        },
      });
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data;
    },
  });
}

/** One appointment, read in the given clinic (a form passes the clinic it was opened in). */
export async function fetchAppointment({
  appointmentId,
  tenantId,
}: {
  appointmentId: string;
  tenantId?: string | undefined;
}): Promise<Appointment> {
  const result = await getApiClient().GET('/api/v1/appointments/{appointmentId}', {
    params: { path: { appointmentId } },
    headers: requestHeaders({ tenantId }),
  });
  if (!result.data) throw networkError(new Error('Empty answer.'));
  return result.data.data;
}

function useAppointmentQuery(appointmentId: string) {
  const tenantId = useActiveTenantId();
  return {
    queryKey: [tenantId, 'appointments', 'detail', appointmentId],
    enabled: tenantId !== null,
    gcTime: 0,
    queryFn: () => fetchAppointment({ appointmentId }),
  };
}

export function useAppointment(appointmentId: string) {
  return useQuery(useAppointmentQuery(appointmentId));
}

/** For a form that changes what it read: always asked again, so use the data only once `isFetchedAfterMount`. */
export function useFreshAppointment(appointmentId: string) {
  return useQuery({ ...useAppointmentQuery(appointmentId), refetchOnMount: 'always' });
}

export type Booking = components['schemas']['BookAppointmentDto'];

/** Books a time or registers a walk-in, in the clinic the form was opened in. */
export function useBookAppointment() {
  const queryClient = useQueryClient();
  return useMutation({
    // The variables name a patient: not kept once the form is gone.
    gcTime: 0,
    mutationFn: async ({
      body,
      tenantId,
      idempotencyKey,
    }: {
      body: Booking;
      tenantId: string;
      idempotencyKey: string;
    }) => {
      const result = await getApiClient().POST('/api/v1/appointments', {
        body,
        headers: requestHeaders({ tenantId, idempotencyKey }),
      });
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data.data;
    },
    // Whatever the answer: a refusal means the day or the free hours are not what the form showed.
    onSettled: (_appointment, _error, { tenantId }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: [tenantId, 'appointments'] }),
        queryClient.invalidateQueries({ queryKey: [tenantId, 'practitioners', 'availability'] }),
      ]),
  });
}

/** One change of an existing appointment: which, as read in which version, in which clinic. */
export interface AppointmentChange {
  appointmentId: string;
  version: number;
  tenantId: string;
}

/**
 * A change of an existing appointment. The answer replaces the appointment at once; the lists and the free hours are read
 * again whatever the answer was, since a refusal means they were out of date.
 */
function useAppointmentChange<Change extends AppointmentChange>(
  send: (change: Change) => Promise<Appointment | undefined>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    gcTime: 0,
    mutationFn: async (change: Change) => {
      const appointment = await send(change);
      if (!appointment) throw networkError(new Error('Empty answer.'));
      return appointment;
    },
    onSuccess: (appointment, { tenantId, appointmentId }) => {
      queryClient.setQueryData([tenantId, 'appointments', 'detail', appointmentId], appointment);
      queryClient.setQueriesData<Appointment[]>(
        { queryKey: [tenantId, 'appointments', 'day'] },
        (day) => day?.map((item) => (item.id === appointmentId ? appointment : item)),
      );
    },
    onSettled: (_appointment, _error, { tenantId }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: [tenantId, 'appointments'] }),
        queryClient.invalidateQueries({ queryKey: [tenantId, 'practitioners', 'availability'] }),
      ]),
  });
}

const target = ({ appointmentId, tenantId }: AppointmentChange) => ({
  params: { path: { appointmentId } },
  headers: requestHeaders({ tenantId }),
});

export function useCheckIn() {
  return useAppointmentChange(async (change: AppointmentChange) => {
    const result = await getApiClient().POST('/api/v1/appointments/{appointmentId}/check-in', {
      ...target(change),
      body: { version: change.version },
    });
    return result.data?.data;
  });
}

export function useMarkNoShow() {
  return useAppointmentChange(async (change: AppointmentChange) => {
    const result = await getApiClient().POST('/api/v1/appointments/{appointmentId}/no-show', {
      ...target(change),
      body: { version: change.version },
    });
    return result.data?.data;
  });
}

export function useCancelAppointment() {
  return useAppointmentChange(async (change: AppointmentChange & { reason: string }) => {
    const result = await getApiClient().POST('/api/v1/appointments/{appointmentId}/cancel', {
      ...target(change),
      body: { version: change.version, reason: change.reason },
    });
    return result.data?.data;
  });
}

/** What an edit may change; the version is passed beside it. */
export type AppointmentEdit = Omit<components['schemas']['RescheduleAppointmentDto'], 'version'>;

/** Moves or edits a booked appointment. A stale version is `409 VERSION_CONFLICT`. */
export function useRescheduleAppointment() {
  return useAppointmentChange(async (change: AppointmentChange & { changes: AppointmentEdit }) => {
    const result = await getApiClient().PATCH('/api/v1/appointments/{appointmentId}', {
      ...target(change),
      body: { version: change.version, ...change.changes },
    });
    return result.data?.data;
  });
}
