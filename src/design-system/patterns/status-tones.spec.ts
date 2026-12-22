import { describe, expect, it } from 'vitest';

import { STATUS_TONES } from './status-tones.ts';

describe('STATUS_TONES (the one status colour map, plans/17-ui-revamp.md §2.2)', () => {
  it('maps every status the app shows, unchanged from the per-feature maps it replaces', () => {
    expect(STATUS_TONES).toEqual({
      appointment: {
        scheduled: 'info',
        checked_in: 'success',
        completed: 'neutral',
        cancelled: 'danger',
        no_show: 'warning',
      },
      consultation: { draft: 'info', finalized: 'success', voided: 'neutral' },
      member: { active: 'success', suspended: 'warning', removed: 'neutral', invited: 'info' },
      invitation: { pending: 'info', accepted: 'success', revoked: 'neutral', expired: 'warning' },
      branch: { active: 'success', inactive: 'neutral' },
      practitioner: { active: 'success', inactive: 'neutral' },
      service: { active: 'success', inactive: 'neutral' },
      patient: { active: 'success', archived: 'neutral' },
      clinic: { active: 'success', suspended: 'warning', deactivated: 'neutral' },
      user: { pending: 'info', active: 'success', deactivated: 'neutral' },
    });
  });

  it('gives the same word the same tone wherever it appears', () => {
    const toneByWord = new Map<string, Set<string>>();
    for (const statuses of Object.values(STATUS_TONES)) {
      for (const [word, tone] of Object.entries(statuses)) {
        toneByWord.set(word, (toneByWord.get(word) ?? new Set()).add(tone));
      }
    }
    for (const [word, tones] of toneByWord) {
      expect([...tones], word).toHaveLength(1);
    }
  });

  it('keeps red for what went wrong: only a cancelled appointment is "danger"', () => {
    const danger = Object.entries(STATUS_TONES).flatMap(([kind, statuses]) =>
      Object.entries(statuses)
        .filter(([, tone]) => tone === 'danger')
        .map(([word]) => `${kind}.${word}`),
    );
    expect(danger).toEqual(['appointment.cancelled']);
  });
});
