import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { saveBlob } from './download.ts';

let created: Blob[] = [];
let revoked: string[] = [];
let clicked: { href: string; download: string; inDocument: boolean }[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  created = [];
  revoked = [];
  clicked = [];
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    value: (blob: Blob) => {
      created.push(blob);
      return `blob:test/${String(created.length)}`;
    },
  });
  Object.defineProperty(URL, 'revokeObjectURL', {
    configurable: true,
    value: (url: string) => revoked.push(url),
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    clicked.push({ href: this.href, download: this.download, inDocument: this.isConnected });
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  Reflect.deleteProperty(URL, 'createObjectURL');
  Reflect.deleteProperty(URL, 'revokeObjectURL');
});

describe('saveBlob: a file the browser downloads (plans/10-prescription-sharing.md PS-2)', () => {
  it('downloads the blob under its file name, through a link that is not left in the page', () => {
    const blob = new Blob(['%PDF-1.7'], { type: 'application/pdf' });
    saveBlob({ blob, fileName: 'RX-000123.pdf' });
    expect(created).toEqual([blob]);
    expect(clicked).toEqual([{ href: 'blob:test/1', download: 'RX-000123.pdf', inDocument: true }]);
    expect(document.querySelector('a[download]')).toBeNull();
  });

  it('drops the address once the download has started, so the file is not kept', () => {
    saveBlob({ blob: new Blob(['x']), fileName: 'a.pdf' });
    expect(revoked).toEqual([]);
    vi.runAllTimers();
    expect(revoked).toEqual(['blob:test/1']);
  });
});
