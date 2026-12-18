import type { APIRequestContext } from '@playwright/test';

import { accounts } from './accounts.ts';
import { findEmailLink, findSetupLink } from './mail.ts';

const API = `${process.env.E2E_API_ORIGIN ?? 'http://localhost:3000'}/api/v1`;
const PASSWORD = 'an-e2e-clinic-password-2026';

interface Person {
  email: string;
  password: string;
  fullName: string;
}

/** A clinic made for the consultation writing spec: its own people, patients and walk-ins. */
export interface EncounterClinic {
  name: string;
  tenantId: string;
  branchId: string;
  owner: Person;
  /** Holds the doctor role and is a practitioner (it signs). */
  doctor: Person & { displayName: string; membershipId: string };
  nurse: Person;
  /** Checked-in walk-ins, one patient each. */
  patients: {
    id: string;
    email: string;
    fullName: string;
    firstName: string;
    lastName: string;
    appointmentId: string;
  }[];
}

interface Envelope<Data> {
  data: Data;
}

async function call<Data>({
  request,
  method,
  path,
  token,
  tenantId,
  body,
}: {
  request: APIRequestContext;
  method: 'GET' | 'POST';
  path: string;
  token?: string;
  tenantId?: string;
  body?: unknown;
}): Promise<Data> {
  const response = await request.fetch(`${API}${path}`, {
    method,
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(tenantId && { 'X-Expected-Tenant-Id': tenantId }),
    },
    ...(body !== undefined && { data: body }),
  });
  if (!response.ok()) {
    throw new Error(`${method} ${path} answered ${response.status()}: ${await response.text()}`);
  }
  // Some calls (setting up an account, accepting an invitation) answer with no body.
  const text = await response.text();
  return (text === '' ? undefined : (JSON.parse(text) as Envelope<Data>).data) as Data;
}

async function signIn(request: APIRequestContext, account: { email: string; password: string }) {
  const answer = await call<{ accessToken: string; activeTenantId: string | null }>({
    request,
    method: 'POST',
    path: '/auth/login',
    body: { email: account.email, password: account.password },
  });
  return { token: answer.accessToken, tenantId: answer.activeTenantId ?? undefined };
}

const tokenOf = (link: string): string => new URL(link).hash.replace('#token=', '');

/**
 * Creates a clinic through the platform admin's API calls (the same ones its screens make), then its
 * owner, a doctor and a nurse (invited, their emails read from the API's mail files), the doctor's
 * practitioner profile, and two checked-in walk-ins for two patients. Each call counts as one sign-in
 * for the admin and the owner: the API allows 5 an account in 15 minutes.
 */
export async function createEncounterClinic(request: APIRequestContext): Promise<EncounterClinic> {
  const stamp = Date.now();
  const name = `E2E Consultations ${stamp}`;
  const owner: Person = {
    email: `e2e-owner-${stamp}@example.test`,
    password: PASSWORD,
    fullName: 'E2E Consultations Owner',
  };
  const admin = await signIn(request, accounts.admin);
  await call({
    request,
    method: 'POST',
    path: '/admin/tenants',
    token: admin.token,
    body: {
      name,
      slug: `e2e-consultations-${stamp}`,
      ownerEmail: owner.email,
      ownerFullName: owner.fullName,
    },
  });
  await call({
    request,
    method: 'POST',
    path: '/auth/account/setup',
    body: {
      token: tokenOf(await findSetupLink({ to: owner.email })),
      newPassword: owner.password,
      fullName: owner.fullName,
    },
  });
  const session = await signIn(request, owner);
  const tenantId = session.tenantId ?? '';
  const asOwner = { request, token: session.token, tenantId };

  const roles = await call<{ id: string; key: string }[]>({
    ...asOwner,
    method: 'GET',
    path: '/roles',
  });
  const roleId = (key: string): string => {
    const role = roles.find((item) => item.key === key);
    if (!role) throw new Error(`No ${key} role in the new clinic.`);
    return role.id;
  };
  const invite = async (person: Person, role: 'doctor' | 'nurse'): Promise<void> => {
    await call({
      ...asOwner,
      method: 'POST',
      path: '/invitations',
      body: { email: person.email, roleId: roleId(role) },
    });
    await call({
      request,
      method: 'POST',
      path: '/invitations/accept',
      body: {
        token: tokenOf(await findEmailLink({ to: person.email, path: '/accept-invitation' })),
        newPassword: person.password,
        fullName: person.fullName,
      },
    });
  };
  const doctor: Person = {
    email: `e2e-doctor-${stamp}@example.test`,
    password: PASSWORD,
    fullName: 'E2E Doctor',
  };
  const nurse: Person = {
    email: `e2e-nurse-${stamp}@example.test`,
    password: PASSWORD,
    fullName: 'E2E Nurse',
  };
  await invite(doctor, 'doctor');
  await invite(nurse, 'nurse');

  const members = await call<{ membershipId: string; email: string }[]>({
    ...asOwner,
    method: 'GET',
    path: '/members?pageSize=100',
  });
  const membershipId = members.find((member) => member.email === doctor.email)?.membershipId ?? '';
  const displayName = 'Dra. E2E Doctor, MD';
  await call({
    ...asOwner,
    method: 'POST',
    path: '/practitioners',
    body: { membershipId, displayName, specialization: 'Family Medicine' },
  });

  const branches = await call<{ id: string }[]>({ ...asOwner, method: 'GET', path: '/branches' });
  const branchId = branches[0]?.id ?? '';
  const patients: EncounterClinic['patients'] = [];
  for (const [firstName, lastName] of [
    ['Juana', 'Pasyente'],
    ['Pedro', 'Pasyente'],
  ] as const) {
    const email = `e2e-${firstName.toLowerCase()}-${stamp}@example.test`;
    const patient = await call<{ id: string }>({
      ...asOwner,
      method: 'POST',
      path: '/patients',
      body: { firstName, lastName, sex: 'female', birthDate: '1990-05-17', email },
    });
    // A walk-in arrives checked in.
    const appointment = await call<{ id: string }>({
      ...asOwner,
      method: 'POST',
      path: '/appointments',
      body: {
        kind: 'walk_in',
        branchId,
        patientId: patient.id,
        practitionerMembershipId: membershipId,
        reason: 'E2E walk-in',
      },
    });
    patients.push({
      id: patient.id,
      email,
      fullName: `${firstName} ${lastName}`,
      firstName,
      lastName,
      appointmentId: appointment.id,
    });
  }
  return {
    name,
    tenantId,
    branchId,
    owner,
    doctor: { ...doctor, displayName, membershipId },
    nurse,
    patients,
  };
}

/** Another checked-in walk-in for one of the clinic's patients (a new visit), booked by the owner. */
export async function bookWalkIn({
  request,
  clinic,
  patientId,
}: {
  request: APIRequestContext;
  clinic: EncounterClinic;
  patientId: string;
}): Promise<string> {
  const session = await signIn(request, clinic.owner);
  const appointment = await call<{ id: string }>({
    request,
    method: 'POST',
    path: '/appointments',
    token: session.token,
    tenantId: clinic.tenantId,
    body: {
      kind: 'walk_in',
      branchId: clinic.branchId,
      patientId,
      practitionerMembershipId: clinic.doctor.membershipId,
      reason: 'E2E walk-in, another visit',
    },
  });
  return appointment.id;
}
