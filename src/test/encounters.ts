/** A consultation as the API answers it: a draft at Main, started 9:05 AM on 7 December 2026 in Manila. */
export function encounterAnswer(over: Record<string, unknown> = {}) {
  return {
    id: 'en000000-0000-4000-8000-000000000001',
    status: 'draft',
    branchId: 'a0000000-0000-4000-8000-000000000001',
    appointmentId: 'ap000000-0000-4000-8000-000000000001',
    patient: {
      id: 'p1',
      patientNumber: 'P-000001',
      firstName: 'Juan',
      lastName: 'Dela Cruz',
      sex: 'male',
      birthDate: '1985-03-02',
    },
    practitioner: { membershipId: 'm1', profileId: 'pr1', displayName: 'Dr. Dan Doctor, MD' },
    chiefComplaint: null,
    subjective: null,
    objective: null,
    assessment: null,
    plan: null,
    vitalSigns: [],
    diagnoses: [],
    amendments: [],
    prescription: null,
    startedAt: '2026-12-07T01:05:00.000Z',
    finalizedAt: null,
    finalizedBy: null,
    voidedAt: null,
    voidReason: null,
    version: 1,
    createdAt: '2026-12-07T01:05:00.000Z',
    updatedAt: '2026-12-07T01:05:00.000Z',
    ...over,
  };
}

/** A medicine on a prescription, as the API answers it (blank optional fields are `null`). */
export function medicineAnswer(over: Record<string, unknown> = {}) {
  return {
    position: 1,
    genericName: 'Amoxicillin',
    brandName: 'Amoxil',
    strength: '500 mg',
    dosageForm: 'capsule',
    quantity: '#21',
    instructions: 'One capsule three times a day',
    duration: '7 days',
    ...over,
  };
}

/** A draft consultation's prescription: one medicine, not yet numbered or issued. */
export function prescriptionAnswer(over: Record<string, unknown> = {}) {
  return {
    id: 'rx000000-0000-4000-8000-000000000001',
    items: [medicineAnswer()],
    notes: null,
    prescriptionNumber: null,
    issuedAt: null,
    ...over,
  };
}
