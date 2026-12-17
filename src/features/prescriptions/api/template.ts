import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getApiClient, requestHeaders } from '@/api/client.ts';
import { asApiError, networkError } from '@/api/errors.ts';
import type { components } from '@/api/schema';
import { useActiveTenantId } from '@/api/session/session-store.ts';

import type { PrescriptionPrint } from './print.ts';

export type PrescriptionTemplate = components['schemas']['PrescriptionTemplateResponse'];
export type PrescriptionTemplateBody = components['schemas']['SavePrescriptionTemplateDto'];

const templateKey = ({ tenantId, profileId }: { tenantId: string | null; profileId: string }) => [
  tenantId,
  'prescription-template',
  profileId,
];

/**
 * A doctor's prescription template (P10-55): the saved one, or the defaults with `version` 0. It is a
 * setting, not a medical record, so the ordinary query rules apply.
 */
export function usePrescriptionTemplate(profileId: string) {
  const tenantId = useActiveTenantId();
  return useQuery({
    queryKey: templateKey({ tenantId, profileId }),
    enabled: tenantId !== null,
    queryFn: async () => {
      const result = await getApiClient().GET(
        '/api/v1/practitioners/{profileId}/prescription-template',
        { params: { path: { profileId } } },
      );
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data.data;
    },
  });
}

/**
 * Saves the whole template with the `version` that was read. The answer replaces the cached template at
 * once and the specimen is read again. After `VERSION_CONFLICT` the template is read again, so the page
 * has the version to save on.
 */
export function useSavePrescriptionTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      profileId,
      tenantId,
      body,
    }: {
      profileId: string;
      tenantId: string;
      body: PrescriptionTemplateBody;
    }) => {
      const result = await getApiClient().PUT(
        '/api/v1/practitioners/{profileId}/prescription-template',
        { params: { path: { profileId } }, body, headers: requestHeaders({ tenantId }) },
      );
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data.data;
    },
    onSuccess: (saved, { profileId, tenantId }) => {
      queryClient.setQueryData(templateKey({ tenantId, profileId }), saved);
      void queryClient.invalidateQueries({
        queryKey: [tenantId, 'prescription-specimen', profileId],
      });
    },
    onError: (error, { profileId, tenantId }) => {
      if (asApiError(error).code === 'VERSION_CONFLICT') {
        void queryClient.invalidateQueries({ queryKey: templateKey({ tenantId, profileId }) });
      }
    },
  });
}

/**
 * The specimen of the saved template at one branch (P10-57): a print document with an invented patient.
 * It is not logged, but it can carry the doctor's signature image, so it is dropped the moment nothing
 * shows it. It is read when the page opens, after a save and when the branch changes, never on focus.
 */
export function usePrescriptionSpecimen({
  profileId,
  branchId,
}: {
  profileId: string;
  /** `''` while no branch is known (nothing is asked). */
  branchId: string;
}) {
  const tenantId = useActiveTenantId();
  return useQuery<PrescriptionPrint>({
    queryKey: [tenantId, 'prescription-specimen', profileId, branchId],
    enabled: tenantId !== null && branchId !== '',
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: async () => {
      const result = await getApiClient().GET(
        '/api/v1/practitioners/{profileId}/prescription-template/preview',
        { params: { path: { profileId }, query: { branchId } } },
      );
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data.data;
    },
  });
}
