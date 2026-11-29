import { useActiveTenantId } from '@/api/session/session-store.ts';
import { useDirectory } from '@/features/practitioners/api/directory.ts';
import { useServices } from '@/features/services/api/services.ts';
import { useKeptForClinic } from '@/lib/opened-clinic.tsx';

/**
 * What the booking and edit forms choose from: every practitioner, those with hours at the branch, and
 * the services on offer, kept as read in the form's clinic.
 */
export function useAppointmentChoices({
  tenantId,
  branchId,
}: {
  tenantId: string;
  /** Undefined while no branch is chosen. */
  branchId: string | undefined;
}) {
  const everyone = useDirectory({ practitionersOnly: true });
  const here = useDirectory({
    practitionersOnly: true,
    branchId,
    enabled: branchId !== undefined,
  });
  const serviceList = useServices({ pageSize: 100 });
  const practitioners = useKeptForClinic({ data: everyone.data, tenantId });
  const atBranch = useKeptForClinic({ data: here.data, tenantId, key: branchId ?? '' });
  const services = useKeptForClinic({ data: serviceList.data?.data, tenantId });
  // In another clinic, switched to in another tab, the form's choices mean nothing: nothing more is
  // read for them, and what fails there is not the form's business.
  const isOpen = useActiveTenantId() === tenantId;

  return {
    isOpen,
    /** Undefined until read. */
    practitioners,
    atBranch: atBranch ?? [],
    /** Undefined until read. */
    services,
    readFailure: isOpen ? [everyone, here, serviceList].find((query) => query.isError) : undefined,
    refetchPractitioners: (): void => {
      void everyone.refetch();
      void here.refetch();
    },
    refetchServices: (): void => {
      void serviceList.refetch();
    },
  };
}

export type AppointmentChoices = ReturnType<typeof useAppointmentChoices>;
