/** The note the backend wrote on allergy text moved from the old patient field (backend 5.4a). */
const MOVED_ALLERGY_NOTE = 'Moved from the patient record; not yet reviewed by a clinician';

/** An allergy moved from the patient record, which a clinician has not reviewed yet (P10-36). */
export function isMovedAllergy(allergy: { notes: string | null }): boolean {
  return allergy.notes === MOVED_ALLERGY_NOTE;
}
