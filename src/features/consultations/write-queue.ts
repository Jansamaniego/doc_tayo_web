/** Waiting writes that were not sent, because one before them failed. */
export class WriteNotSent extends Error {
  constructor() {
    super('Not sent: an earlier change for this consultation failed.');
    this.name = 'WriteNotSent';
  }
}

interface Versioned {
  version: number;
}

interface Waiting<Answer> {
  write: (version: number) => Promise<Answer>;
  resolve: (answer: Answer) => void;
  reject: (error: unknown) => void;
}

/**
 * One write at a time for one consultation, in the order they were made, each sent with the version
 * of the answer before it (docs/consultations-integration.md: two writes in flight make the second
 * stale). A failure stops the queue: the writes waiting behind it are not sent, and nothing more is
 * until the screen has read the record again and calls `restart`.
 */
export function createWriteQueue<Answer extends Versioned>({
  version,
  onAnswer,
}: {
  /** The version of the record as read. */
  version: number;
  /** Every answer, in order: it replaces the record on screen. */
  onAnswer: (answer: Answer) => void;
}) {
  let current = version;
  let stopped = false;
  let sending = false;
  const waiting: Waiting<Answer>[] = [];

  async function next(): Promise<void> {
    const item = waiting.shift();
    if (!item) {
      sending = false;
      return;
    }
    sending = true;
    try {
      const answer = await item.write(current);
      current = answer.version;
      onAnswer(answer);
      item.resolve(answer);
    } catch (error) {
      stopped = true;
      item.reject(error);
      for (const left of waiting.splice(0)) left.reject(new WriteNotSent());
    }
    await next();
  }

  return {
    /** Sends `write` once the writes before it are answered. */
    push(write: (version: number) => Promise<Answer>): Promise<Answer> {
      if (stopped) return Promise.reject(new WriteNotSent());
      return new Promise<Answer>((resolve, reject) => {
        waiting.push({ write, resolve, reject });
        if (!sending) {
          sending = true;
          void next();
        }
      });
    },
    /** Goes on after a failure, from the record read again. */
    restart(fromVersion: number): void {
      current = fromVersion;
      stopped = false;
    },
    version: (): number => current,
    isStopped: (): boolean => stopped,
    /** A write is being sent or waiting. */
    isBusy: (): boolean => sending || waiting.length > 0,
  };
}

export type WriteQueue<Answer extends Versioned> = ReturnType<typeof createWriteQueue<Answer>>;
