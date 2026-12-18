/** A 1×1 transparent PNG: only its declared size matters for the layout. */
const SIGNATURE =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

export type PaperSize = 'half_letter' | 'a5' | 'letter' | 'a4';

/**
 * What `GET /encounters/:id/prescription/print` answers, made up to try many sizes without writing
 * anything: a heavy header (a header line, two hours lines, a footer note), a brand on every medicine,
 * notes and an embedded signature. The print spec fulfils the real request with it.
 */
export function printDocument({
  medicines,
  paperSize,
  verificationUrl = null,
}: {
  medicines: number;
  paperSize: PaperSize;
  /** The active share link, drawn as a QR in the footer. */
  verificationUrl?: string | null;
}) {
  return {
    isDraft: false,
    isSpecimen: false,
    verificationUrl,
    paperSize,
    prescriptionNumber: 'RX-000321',
    issuedAt: '2026-12-17T02:15:00.000Z',
    header: {
      clinicName: 'Sunrise Clinic',
      branchName: 'Main',
      branchAddress: '12 Rizal Street, Barangay San Roque, Quezon City',
      contactPhone: '+63281234567',
      contactEmail: 'hello@sunrise.test',
      prescriberName: 'Dr. Dan Doctor, MD',
      specialization: 'Family medicine',
      headerLines: ['Diplomate, Philippine Academy of Family Physicians'],
      clinicHoursLines: ['Mon–Fri 9:00 AM–12:00 PM', 'Mon–Fri 1:00 PM–5:00 PM'],
    },
    patient: {
      fullName: 'Juan Dela Cruz',
      ageYears: 41,
      sex: 'male',
      address: '5 Mabini Street, Barangay Poblacion, Manila',
      date: '2026-12-17',
    },
    items: Array.from({ length: medicines }, (_, index) => ({
      position: index + 1,
      genericName: `Medicine ${String(index + 1)}`,
      brandName: `Brand ${String(index + 1)}`,
      strength: '500 mg',
      dosageForm: 'capsule',
      quantity: '#21',
      instructions: 'One capsule three times a day after meals',
      duration: '7 days',
    })),
    notes: 'Return in one week, or sooner if the fever does not settle.',
    footer: {
      prescriberName: 'Dr. Dan Doctor, MD',
      prcLicenseNumber: '0123456',
      ptrNumber: '7654321',
      footerNote: 'Please bring this prescription on your next visit.',
      signature: { imageDataUrl: SIGNATURE, widthPx: 300, heightPx: 90 },
      signatureLine: 'embedded',
    },
  };
}
