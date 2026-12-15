import { describe, expect, it } from 'vitest';

import { createWriteQueue, WriteNotSent } from './write-queue.ts';

interface Answer {
  version: number;
  note: string;
}

/** A write that waits until released, and says which version it was sent with. */
function heldWrite(note: string) {
  const sent: number[] = [];
  let release: (answer: Answer) => void = () => undefined;
  let refuse: (error: Error) => void = () => undefined;
  const write = (version: number) => {
    sent.push(version);
    return new Promise<Answer>((resolve, reject) => {
      release = resolve;
      refuse = reject;
    });
  };
  return {
    write,
    sent,
    answer: (version: number) => {
      release({ version, note });
    },
    fail: (error: Error) => {
      refuse(error);
    },
  };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('createWriteQueue (one write at a time per consultation)', () => {
  it('sends each write with the version the answer before it gave', async () => {
    const answers: Answer[] = [];
    const queue = createWriteQueue<Answer>({
      version: 3,
      onAnswer: (answer) => {
        answers.push(answer);
      },
    });
    const first = heldWrite('first');
    const second = heldWrite('second');
    const done = [queue.push(first.write), queue.push(second.write)];
    await settle();
    expect(first.sent).toEqual([3]);
    // The second waits for the first to be answered.
    expect(second.sent).toEqual([]);
    first.answer(4);
    await settle();
    expect(second.sent).toEqual([4]);
    second.answer(5);
    await expect(Promise.all(done)).resolves.toEqual([
      { version: 4, note: 'first' },
      { version: 5, note: 'second' },
    ]);
    expect(answers.map((answer) => answer.note)).toEqual(['first', 'second']);
    expect(queue.version()).toBe(5);
  });

  it('stops at a failure: the failed write rejects, the waiting ones are not sent', async () => {
    const queue = createWriteQueue<Answer>({ version: 1, onAnswer: () => undefined });
    const first = heldWrite('first');
    const second = heldWrite('second');
    const failed = queue.push(first.write);
    const waiting = queue.push(second.write);
    await settle();
    const conflict = new Error('VERSION_CONFLICT');
    first.fail(conflict);
    await expect(failed).rejects.toBe(conflict);
    await expect(waiting).rejects.toBeInstanceOf(WriteNotSent);
    expect(second.sent).toEqual([]);
    // Nothing else is sent until the screen has read the record again.
    const later = heldWrite('later');
    await expect(queue.push(later.write)).rejects.toBeInstanceOf(WriteNotSent);
    expect(later.sent).toEqual([]);
    expect(queue.isStopped()).toBe(true);
  });

  it('goes on from the version of the record read again', async () => {
    const queue = createWriteQueue<Answer>({ version: 1, onAnswer: () => undefined });
    const first = heldWrite('first');
    const failed = queue.push(first.write);
    await settle();
    first.fail(new Error('VERSION_CONFLICT'));
    await expect(failed).rejects.toThrow();
    queue.restart(7);
    const next = heldWrite('next');
    const done = queue.push(next.write);
    await settle();
    expect(next.sent).toEqual([7]);
    next.answer(8);
    await expect(done).resolves.toEqual({ version: 8, note: 'next' });
    expect(queue.isStopped()).toBe(false);
  });

  it('says whether a write is waiting or being sent', async () => {
    const queue = createWriteQueue<Answer>({ version: 1, onAnswer: () => undefined });
    expect(queue.isBusy()).toBe(false);
    const first = heldWrite('first');
    const done = queue.push(first.write);
    expect(queue.isBusy()).toBe(true);
    await settle();
    first.answer(2);
    await done;
    expect(queue.isBusy()).toBe(false);
  });

  it('lets two consultations write at the same time', async () => {
    const one = createWriteQueue<Answer>({ version: 1, onAnswer: () => undefined });
    const two = createWriteQueue<Answer>({ version: 1, onAnswer: () => undefined });
    const a = heldWrite('a');
    const b = heldWrite('b');
    void one.push(a.write);
    void two.push(b.write);
    await settle();
    expect([a.sent, b.sent]).toEqual([[1], [1]]);
  });
});
