import { useMutation, useQuery } from '@tanstack/react-query';

import { getApiClient, requestHeaders } from '@/api/client.ts';
import { networkError } from '@/api/errors.ts';
import { fetchPatient } from '@/features/patients/api/patients.ts';

/**
 * The patient's email, to fill in **To** (plans/10-prescription-sharing.md, 10.19). Read when the email
 * dialog opens, only with `patients.read`, in the clinic the dialog was opened in, and not kept.
 */
export function usePatientEmail({
  patientId,
  tenantId,
  enabled,
}: {
  patientId: string;
  tenantId: string;
  enabled: boolean;
}) {
  return useQuery({
    queryKey: [tenantId, 'patients', 'detail', patientId],
    enabled,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    queryFn: () => fetchPatient({ patientId, tenantId }),
    select: (patient) => patient.email,
  });
}

/**
 * Has the clinic email the issued prescription, the PDF attached. A creating request: the dialog
 * sends every press of one email through one idempotent action, so a retry after a timeout cannot
 * send it twice (PS-5).
 */
export function useEmailPrescription() {
  return useMutation({
    mutationFn: async ({
      encounterId,
      tenantId,
      idempotencyKey,
      to,
      message,
    }: {
      encounterId: string;
      tenantId: string;
      idempotencyKey: string;
      to: string;
      message?: string | undefined;
    }) => {
      const result = await getApiClient().POST(
        '/api/v1/encounters/{encounterId}/prescription/email',
        {
          params: { path: { encounterId } },
          body: { to, ...(message !== undefined && { message }) },
          headers: requestHeaders({ tenantId, idempotencyKey }),
        },
      );
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data.data;
    },
  });
}
