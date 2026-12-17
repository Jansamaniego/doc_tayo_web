import { http, HttpResponse } from 'msw';

import { medicineAnswer } from './encounters.ts';
import { server } from './msw/server.ts';

const API = 'http://localhost:3000/api/v1';

/** A 1×1 transparent PNG, standing in for a stored signature. */
export const SIGNATURE_IMAGE =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

/** What `GET …/prescription/print` answers for a signed prescription, with the stored signature. */
export function printDocument(over: Record<string, unknown> = {}) {
  return {
    isDraft: false,
    isSpecimen: false,
    verificationUrl: null,
    paperSize: 'half_letter',
    prescriptionNumber: 'RX-000123',
    issuedAt: '2026-12-07T02:15:00.000Z',
    header: {
      clinicName: 'Sunrise Clinic',
      branchName: 'Main',
      branchAddress: '12 Rizal Street, Quezon City',
      contactPhone: '+63281234567',
      contactEmail: 'hello@sunrise.test',
      prescriberName: 'Dr. Dan Doctor, MD',
      specialization: 'Family medicine',
      headerLines: ['Diplomate, Philippine Academy of Family Physicians'],
      clinicHoursLines: ['Mon–Fri 9:00 AM–12:00 PM'],
    },
    patient: {
      fullName: 'Juan Dela Cruz',
      ageYears: 41,
      sex: 'male',
      address: '5 Mabini Street, Manila',
      date: '2026-12-07',
    },
    items: [
      medicineAnswer(),
      medicineAnswer({
        position: 2,
        genericName: 'Paracetamol',
        brandName: null,
        strength: null,
        dosageForm: null,
        quantity: null,
        instructions: 'When needed',
        duration: null,
      }),
    ],
    notes: 'Back in a week',
    footer: {
      prescriberName: 'Dr. Dan Doctor, MD',
      prcLicenseNumber: '0123456',
      ptrNumber: '7654321',
      footerNote: 'Please bring this prescription on your next visit.',
      signature: { imageDataUrl: SIGNATURE_IMAGE, widthPx: 300, heightPx: 90 },
      signatureLine: 'embedded',
    },
    ...over,
  };
}

/** A draft consultation's preview: no number, no signature, marked as not valid. */
export function draftPrintDocument(over: Record<string, unknown> = {}) {
  const base = printDocument();
  return printDocument({
    isDraft: true,
    prescriptionNumber: null,
    issuedAt: null,
    footer: { ...base.footer, signature: null, signatureLine: 'none' },
    ...over,
  });
}

/**
 * Serves the print answer, counting the reads (each one is logged by the server). `answer` can be a
 * refusal.
 */
export function servePrint(
  encounterId: string,
  answer: () => Response = () => HttpResponse.json({ data: printDocument() }),
): { reads: number } {
  const asked = { reads: 0 };
  server.use(
    http.get(`${API}/encounters/${encounterId}/prescription/print`, () => {
      asked.reads += 1;
      return answer();
    }),
  );
  return asked;
}

/** What `GET …/prescription-template` answers: a saved template (`version` 1) with a stored signature. */
export function templateAnswer(over: Record<string, unknown> = {}) {
  return {
    profileId: 'pr1',
    headerLines: ['Diplomate, Philippine Academy of Family Physicians'],
    footerNote: 'Please bring this prescription on your next visit.',
    showClinicHours: false,
    embedSignature: true,
    paperSize: 'half_letter',
    version: 1,
    updatedAt: '2026-12-01T02:00:00.000Z',
    hasActiveSignature: true,
    ...over,
  };
}

/** What the specimen answers: the print document with an invented patient, marked as a specimen. */
export function specimenDocument(over: Record<string, unknown> = {}) {
  const base = printDocument();
  return printDocument({
    isSpecimen: true,
    prescriptionNumber: null,
    issuedAt: null,
    patient: { ...base.patient, fullName: 'Juan Dela Cruz' },
    ...over,
  });
}

/** What `GET …/signature` answers when the doctor has stored one. */
export function signatureAnswer(over: Record<string, unknown> = {}) {
  return {
    id: 'sig1',
    imageDataUrl: SIGNATURE_IMAGE,
    contentType: 'image/png',
    widthPx: 300,
    heightPx: 90,
    uploadedAt: '2026-12-01T02:00:00.000Z',
    ...over,
  };
}
