import { afterEach, describe, expect, it, vi } from 'vitest';

import { readPreference, writePreference } from './preferences.ts';

afterEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe('preferences', () => {
  it('returns the default when nothing is stored', () => {
    expect(readPreference('sharedComputer')).toBe(false);
    expect(readPreference('lastBranchId')).toBeNull();
  });

  it('round-trips a stored value', () => {
    writePreference('sharedComputer', true);
    expect(readPreference('sharedComputer')).toBe(true);
    writePreference('lastBranchId', '0198a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b');
    expect(readPreference('lastBranchId')).toBe('0198a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b');
  });

  it('falls back to the default for garbage or a wrong type', () => {
    window.localStorage.setItem('doctayo.pref.sharedComputer', 'not json');
    expect(readPreference('sharedComputer')).toBe(false);
    window.localStorage.setItem('doctayo.pref.sharedComputer', JSON.stringify('yes'));
    expect(readPreference('sharedComputer')).toBe(false);
  });

  it('remembers the language on this device, English until one is chosen', () => {
    expect(readPreference('language')).toBe('en');
    writePreference('language', 'fil');
    expect(readPreference('language')).toBe('fil');
    window.localStorage.setItem('doctayo.pref.language', JSON.stringify('pseudo'));
    expect(readPreference('language')).toBe('en');
    window.localStorage.setItem('doctayo.pref.language', JSON.stringify('de'));
    expect(readPreference('language')).toBe('en');
  });

  it('keeps a stored "no branch", and refuses a branch that is not text', () => {
    writePreference('lastBranchId', 'b1');
    writePreference('lastBranchId', null);
    expect(readPreference('lastBranchId')).toBeNull();
    window.localStorage.setItem('doctayo.pref.lastBranchId', JSON.stringify(42));
    expect(readPreference('lastBranchId')).toBeNull();
    window.localStorage.setItem('doctayo.pref.sharedComputer', JSON.stringify(null));
    expect(readPreference('sharedComputer')).toBe(false);
  });

  it('remembers whether the side bar is collapsed, and follows the screen until it is chosen', () => {
    expect(readPreference('sidebarCollapsed')).toBeNull();
    writePreference('sidebarCollapsed', true);
    expect(readPreference('sidebarCollapsed')).toBe(true);
    window.localStorage.setItem('doctayo.pref.sidebarCollapsed', JSON.stringify('yes'));
    expect(readPreference('sidebarCollapsed')).toBeNull();
  });

  it('survives storage that throws (private mode, blocked storage)', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readPreference('sharedComputer')).toBe(false);
    expect(() => {
      writePreference('sharedComputer', true);
    }).not.toThrow();
  });
});
