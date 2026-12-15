import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAutosave } from './use-autosave.ts';

/** A save the spec answers by hand. */
function controlledSave() {
  const calls: { value: string | null; resolve: () => void; reject: (error: unknown) => void }[] =
    [];
  const save = vi.fn(
    (value: string | null) =>
      new Promise<void>((resolve, reject) => {
        calls.push({ value, resolve, reject });
      }),
  );
  return { save, calls };
}

const wait = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

function setUp(saved: string | null = null) {
  const { save, calls } = controlledSave();
  const hook = renderHook((props: { saved: string | null }) => useAutosave({ ...props, save }), {
    initialProps: { saved },
  });
  return { hook, save, calls };
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-07T02:42:00.000Z') });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('useAutosave (a note saves after a pause in typing, never on a timer)', () => {
  it('starts with what was saved, blank for nothing', () => {
    expect(setUp('Cough').hook.result.current.text).toBe('Cough');
    expect(setUp(null).hook.result.current.text).toBe('');
  });

  it('saves 3 seconds after the last keystroke, and only then', async () => {
    const { hook, save, calls } = setUp();
    act(() => {
      hook.result.current.change('C');
    });
    await wait(2000);
    act(() => {
      hook.result.current.change('Cough');
    });
    await wait(2999);
    expect(save).not.toHaveBeenCalled();
    expect(hook.result.current.status.kind).toBe('pending');
    await wait(1);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith('Cough');
    expect(hook.result.current.status.kind).toBe('saving');
    await act(async () => {
      calls[0]?.resolve();
      await Promise.resolve();
    });
    expect(hook.result.current.status).toEqual({ kind: 'saved', at: '2026-12-07T02:42:05.000Z' });
    await wait(60_000);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('saves at once when the field loses focus, and on flush (before leaving or signing)', async () => {
    const { hook, save, calls } = setUp();
    act(() => {
      hook.result.current.change('Cough');
      hook.result.current.blur();
    });
    expect(save).toHaveBeenCalledWith('Cough');
    await act(async () => {
      calls[0]?.resolve();
      await Promise.resolve();
    });
    act(() => {
      hook.result.current.change('Cough and fever');
    });
    let flushed = false;
    act(() => {
      void hook.result.current.flush().then(() => {
        flushed = true;
      });
    });
    expect(save).toHaveBeenLastCalledWith('Cough and fever');
    expect(flushed).toBe(false);
    await act(async () => {
      calls[1]?.resolve();
      await Promise.resolve();
    });
    expect(flushed).toBe(true);
    // The timer of the last keystroke does not save it a second time.
    await wait(5000);
    expect(save).toHaveBeenCalledTimes(2);
  });

  it('sends nothing when nothing changed, and blank as null with the text kept exactly as typed', async () => {
    const { hook, save, calls } = setUp('Cough');
    act(() => {
      hook.result.current.change('Cough!');
      hook.result.current.change('Cough');
      hook.result.current.blur();
    });
    await act(() => hook.result.current.flush());
    expect(save).not.toHaveBeenCalled();
    expect(hook.result.current.hasUnsaved()).toBe(false);

    act(() => {
      hook.result.current.change('  Cough  \n');
      hook.result.current.blur();
    });
    expect(save).toHaveBeenLastCalledWith('  Cough  \n');
    await act(async () => {
      calls[0]?.resolve();
      await Promise.resolve();
    });
    hook.rerender({ saved: '  Cough  \n' });
    act(() => {
      hook.result.current.change('   ');
      hook.result.current.blur();
    });
    expect(save).toHaveBeenLastCalledWith(null);
  });

  it('sends one save at a time, then the latest text', async () => {
    const { hook, save, calls } = setUp();
    act(() => {
      hook.result.current.change('Cough');
      hook.result.current.blur();
    });
    act(() => {
      hook.result.current.change('Cough and fever');
      hook.result.current.blur();
    });
    await wait(3000);
    expect(save).toHaveBeenCalledTimes(1);
    await act(async () => {
      calls[0]?.resolve();
      await Promise.resolve();
    });
    hook.rerender({ saved: 'Cough' });
    await wait(0);
    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith('Cough and fever');
  });

  it('keeps the text after a failure, saves nothing by itself, and saves again when asked or typed', async () => {
    const { hook, save, calls } = setUp();
    act(() => {
      hook.result.current.change('Cough');
      hook.result.current.blur();
    });
    const failure = new Error('No');
    await act(async () => {
      calls[0]?.reject(failure);
      await Promise.resolve();
    });
    expect(hook.result.current.status).toEqual({ kind: 'failed', error: failure });
    expect(hook.result.current.text).toBe('Cough');
    expect(hook.result.current.hasUnsaved()).toBe(true);
    await wait(60_000);
    expect(save).toHaveBeenCalledTimes(1);

    act(() => {
      hook.result.current.saveAgain();
    });
    expect(save).toHaveBeenCalledTimes(2);
    await act(async () => {
      calls[1]?.reject(failure);
      await Promise.resolve();
    });
    act(() => {
      hook.result.current.change('Cough!');
    });
    await wait(3000);
    expect(save).toHaveBeenCalledTimes(3);
    expect(save).toHaveBeenLastCalledWith('Cough!');
  });

  it('takes a newer saved text when the person had not changed it, and keeps theirs when they had', () => {
    const { hook } = setUp('Cough');
    hook.rerender({ saved: 'Cough, read again' });
    expect(hook.result.current.text).toBe('Cough, read again');

    act(() => {
      hook.result.current.change('My words');
    });
    hook.rerender({ saved: 'Someone else’s words' });
    expect(hook.result.current.text).toBe('My words');
    expect(hook.result.current.hasUnsaved()).toBe(true);
  });

  it('says there is something unsaved while typing, waiting or saving', async () => {
    const { hook, calls } = setUp();
    expect(hook.result.current.hasUnsaved()).toBe(false);
    expect(hook.result.current.unsavedText()).toBeUndefined();
    act(() => {
      hook.result.current.change('Cough');
    });
    expect(hook.result.current.hasUnsaved()).toBe(true);
    expect(hook.result.current.unsavedText()).toBe('Cough');
    act(() => {
      hook.result.current.blur();
    });
    expect(hook.result.current.hasUnsaved()).toBe(true);
    await act(async () => {
      calls[0]?.resolve();
      await Promise.resolve();
    });
    hook.rerender({ saved: 'Cough' });
    expect(hook.result.current.hasUnsaved()).toBe(false);
    expect(hook.result.current.unsavedText()).toBeUndefined();
  });

  it('saves nothing once no screen shows it', async () => {
    const { hook, save } = setUp();
    act(() => {
      hook.result.current.change('Cough');
    });
    hook.unmount();
    await wait(5000);
    expect(save).not.toHaveBeenCalled();
  });
});
