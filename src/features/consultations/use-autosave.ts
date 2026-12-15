import { useEffect, useState, useSyncExternalStore } from 'react';

/** The pause in typing after which a note saves (plans/10-consultations.md, P10-8). */
const PAUSE_MS = 3000;

export type AutosaveStatus =
  | { kind: 'idle' }
  /** Typed, waiting for the pause. */
  | { kind: 'pending' }
  | { kind: 'saving' }
  | { kind: 'saved'; at: string }
  /** Nothing more is sent until the person types again or asks. */
  | { kind: 'failed'; error: unknown };

interface Snapshot {
  text: string;
  status: AutosaveStatus;
}

/** Blank text is sent as `null`; anything else exactly as typed, spaces included. */
const toSent = (text: string): string | null => (text.trim() === '' ? null : text);

function createAutosave(saved: string | null) {
  /** Set from the screen after each render, so it always sends with the latest record. */
  let save: (value: string | null) => Promise<void> = () => Promise.resolve();
  let snapshot: Snapshot = { text: saved ?? '', status: { kind: 'idle' } };
  /** What the server holds, as far as this screen knows. */
  let baseline = saved;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<void> | undefined;
  let again = false;
  let attached = true;
  const listeners = new Set<() => void>();

  const set = (next: Partial<Snapshot>): void => {
    snapshot = { ...snapshot, ...next };
    for (const listener of listeners) listener();
  };
  const changed = (): boolean => toSent(snapshot.text) !== baseline;
  const goOn = (): boolean => attached && again && changed();
  const clearTimer = (): void => {
    clearTimeout(timer);
    timer = undefined;
  };

  /** One save at a time: what is typed meanwhile goes in the next one. */
  function saveNow(): Promise<void> {
    clearTimer();
    if (running) {
      again = true;
      return running;
    }
    if (!attached || !changed()) {
      if (snapshot.status.kind === 'pending') set({ status: { kind: 'idle' } });
      return Promise.resolve();
    }
    running = (async () => {
      do {
        again = false;
        const value = toSent(snapshot.text);
        set({ status: { kind: 'saving' } });
        try {
          await save(value);
        } catch (error) {
          set({ status: { kind: 'failed', error } });
          return;
        }
        baseline = value;
        set({
          status: changed() ? { kind: 'pending' } : { kind: 'saved', at: new Date().toISOString() },
        });
      } while (goOn());
    })().finally(() => {
      running = undefined;
    });
    return running;
  }

  return {
    get: (): Snapshot => snapshot,
    subscribe: (listener: () => void): (() => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setSave: (next: typeof save): void => {
      save = next;
    },
    change: (text: string): void => {
      clearTimer();
      set({ text });
      if (!changed()) {
        if (snapshot.status.kind === 'pending') set({ status: { kind: 'idle' } });
        return;
      }
      if (snapshot.status.kind !== 'saving') set({ status: { kind: 'pending' } });
      timer = setTimeout(() => void saveNow(), PAUSE_MS);
    },
    /** Leaving the field, and before leaving the page or signing: saves at once. */
    flush: saveNow,
    /**
     * The server's text changed (an answer, or the record read again): an untouched field takes it,
     * a field the person changed keeps their text.
     */
    follow: (next: string | null): void => {
      if (next === baseline) return;
      const untouched = toSent(snapshot.text) === baseline;
      baseline = next;
      if (untouched) set({ text: next ?? '' });
      if (!changed() && snapshot.status.kind === 'pending') set({ status: { kind: 'idle' } });
    },
    hasUnsaved: (): boolean => running !== undefined || changed(),
    /** What was typed and is not saved yet, if anything. */
    unsavedText: (): string | undefined =>
      (running !== undefined || changed()) && snapshot.text.trim() !== ''
        ? snapshot.text
        : undefined,
    attach: (): (() => void) => {
      attached = true;
      return () => {
        attached = false;
        clearTimer();
      };
    },
  };
}

/**
 * One text field that saves itself: 3 seconds after typing stops, when it loses focus, and on
 * `flush`; never on a timer, and never when nothing changed (every save that changes something is
 * written to the clinic's audit log). A failure keeps the text and sends nothing more until the
 * person types again or presses Save again.
 */
export function useAutosave({
  saved,
  save,
}: {
  /** The server's text; null for none. */
  saved: string | null;
  save: (value: string | null) => Promise<void>;
}) {
  const [autosave] = useState(() => createAutosave(saved));
  useEffect(() => {
    autosave.setSave(save);
  });
  useEffect(() => autosave.attach(), [autosave]);
  useEffect(() => {
    autosave.follow(saved);
  }, [autosave, saved]);
  const { text, status } = useSyncExternalStore(autosave.subscribe, autosave.get);
  return {
    text,
    status,
    change: autosave.change,
    blur: (): void => void autosave.flush(),
    flush: autosave.flush,
    saveAgain: (): void => void autosave.flush(),
    hasUnsaved: autosave.hasUnsaved,
    unsavedText: autosave.unsavedText,
  };
}

export type Autosave = ReturnType<typeof useAutosave>;
