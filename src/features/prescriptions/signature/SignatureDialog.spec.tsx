import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fireEvent } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';

import { sessionStore } from '@/api/session/session-store.ts';
import { notify, ToastRegion } from '@/design-system/components/toast.tsx';
import { server } from '@/test/msw/server.ts';
import { signatureAnswer } from '@/test/prescription-print.ts';
import { renderWithProviders } from '@/test/render.tsx';

import type { pngFromFile as PngFromFile } from './signature-image.ts';
import { SignatureDialog } from './SignatureDialog.tsx';

const API = 'http://localhost:3000/api/v1';
const DRAWN = 'data:image/png;base64,DRAWN';
const UPLOADED = 'data:image/png;base64,UPLOADED';

// jsdom has no canvas and cannot decode a picture (the end-to-end run does both, M20).
const converted = vi.hoisted(() => ({ result: undefined as object | undefined }));
vi.mock('./signature-image.ts', async (importOriginal) => {
  const real = await importOriginal<{ pngFromFile: typeof PngFromFile }>();
  return {
    ...real,
    pngFromFile: (file: File) =>
      converted.result ? Promise.resolve(converted.result) : real.pngFromFile(file),
  };
});

beforeEach(() => {
  converted.result = { status: 'ok', dataUrl: UPLOADED, width: 600, height: 200 };
  // jsdom has no PointerEvent: a mouse event stands in, with the same coordinates.
  Object.defineProperty(globalThis, 'PointerEvent', { value: MouseEvent, configurable: true });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () =>
      ({
        beginPath: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        stroke: vi.fn(),
        clearRect: vi.fn(),
        arc: vi.fn(),
        fill: vi.fn(),
      }) as unknown as CanvasRenderingContext2D,
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(DRAWN);
  sessionStore.set({
    status: 'signed-in',
    user: { id: 'me', email: 'me@example.com', fullName: 'Me' },
    memberships: [
      {
        tenantId: 'clinic-a',
        tenantName: 'Sunrise Clinic',
        tenantStatus: 'active',
        membershipStatus: 'active',
        roles: [{ key: 'doctor', name: 'Doctor' }],
      },
    ],
    activeTenantId: 'clinic-a',
    permissions: ['encounters.sign'],
    platformRole: 'none',
    practitionerProfileId: 'pr1',
    membershipId: null,
  });
});
afterEach(() => {
  Reflect.deleteProperty(globalThis, 'PointerEvent');
  vi.restoreAllMocks();
  sessionStore.set({ status: 'signed-out' });
  notify.clear();
});

const errorBody = (status: number, code: string, details: unknown[] = [], headers = {}) =>
  HttpResponse.json(
    { error: { status, code, message: 'x', requestId: 'req-sg', details } },
    { status, headers },
  );

function serve(reply?: () => Response) {
  const state = { bodies: [] as Record<string, unknown>[], headers: [] as (string | null)[] };
  server.use(
    http.put(`${API}/practitioners/pr1/signature`, async ({ request }) => {
      state.bodies.push((await request.json()) as Record<string, unknown>);
      state.headers.push(request.headers.get('X-Expected-Tenant-Id'));
      return reply ? reply() : HttpResponse.json({ data: signatureAnswer() });
    }),
  );
  return state;
}

function open({ replacing = false } = {}) {
  const onOpenChange = vi.fn();
  const view = renderWithProviders(
    <>
      <SignatureDialog open onOpenChange={onOpenChange} profileId="pr1" replacing={replacing} />
      <ToastRegion />
    </>,
  );
  return { onOpenChange, ...view };
}
const dialog = () => within(screen.getByRole('dialog'));
function draw() {
  const canvas = document.querySelector('canvas');
  if (!canvas) throw new Error('no canvas');
  fireEvent.pointerDown(canvas, { clientX: 10, clientY: 10, pointerId: 1 });
  fireEvent.pointerMove(canvas, { clientX: 40, clientY: 20, pointerId: 1 });
  fireEvent.pointerUp(canvas, { clientX: 40, clientY: 20, pointerId: 1 });
}
const typePassword = (text = 'correct horse') =>
  userEvent.type(screen.getByLabelText('Current password'), text);
const saveButton = () => dialog().getByRole('button', { name: 'Save signature' });
const useUpload = () => userEvent.click(dialog().getByRole('radio', { name: 'Upload a picture' }));
const choose = (file: File) =>
  userEvent.upload(screen.getByLabelText('Picture of your signature'), file);
const png = () => new File(['x'], 'signature.png', { type: 'image/png' });

describe('SignatureDialog: choosing how (P10-59)', () => {
  it('is titled for storing, or for replacing', () => {
    const { unmount } = open();
    expect(screen.getByRole('dialog', { name: 'Store a signature' })).toBeInTheDocument();
    unmount();
    open({ replacing: true });
    expect(screen.getByRole('dialog', { name: 'Replace signature' })).toBeInTheDocument();
  });

  it('offers drawing first and uploading a picture as the other way', async () => {
    open();
    expect(dialog().getByRole('radio', { name: 'Draw' })).toBeChecked();
    expect(document.querySelector('canvas')).not.toBeNull();
    await useUpload();
    expect(document.querySelector('canvas')).toBeNull();
    expect(screen.getByLabelText('Picture of your signature')).toBeInTheDocument();
  });

  it('has no accessibility violations', async () => {
    const { baseElement } = open();
    expect(await axe(baseElement)).toHaveNoViolations();
  });
});

describe('SignatureDialog: storing', () => {
  it('sends the drawing and the password, for the clinic it was opened in, and tells the person', async () => {
    const state = serve();
    const { onOpenChange } = open();
    draw();
    await typePassword();
    await userEvent.click(saveButton());
    await waitFor(() => {
      expect(state.bodies).toEqual([{ imageBase64: DRAWN, currentPassword: 'correct horse' }]);
    });
    expect(state.headers).toEqual(['clinic-a']);
    expect(await screen.findByText('Signature stored.')).toBeInTheDocument();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('sends a chosen picture after showing it', async () => {
    const state = serve();
    open();
    await useUpload();
    await choose(png());
    const preview = await screen.findByRole('img', { name: 'The signature that will be stored' });
    expect(preview).toHaveAttribute('src', UPLOADED);
    await typePassword();
    await userEvent.click(saveButton());
    await waitFor(() => {
      expect(state.bodies).toEqual([{ imageBase64: UPLOADED, currentPassword: 'correct horse' }]);
    });
  });

  it('sends what is on the open way: a picture chosen and then a switch to drawing sends the drawing', async () => {
    const state = serve();
    open();
    await useUpload();
    await choose(png());
    await screen.findByRole('img', { name: 'The signature that will be stored' });
    await userEvent.click(dialog().getByRole('radio', { name: 'Draw' }));
    draw();
    await typePassword();
    await userEvent.click(saveButton());
    await waitFor(() => {
      expect(state.bodies[0]?.imageBase64).toBe(DRAWN);
    });
  });

  it('asks for a signature and a password before sending, on their own fields', async () => {
    const state = serve();
    open();
    await userEvent.click(saveButton());
    expect(
      (await screen.findAllByText('Draw your signature or choose a picture first.')).length,
    ).toBeGreaterThanOrEqual(1);
    expect((await screen.findAllByText('Enter your password.')).length).toBeGreaterThanOrEqual(1);
    expect(state.bodies).toEqual([]);
  });

  it('refuses a file that is not a PNG or JPEG without trying to read it', async () => {
    open();
    await useUpload();
    await userEvent.upload(
      screen.getByLabelText('Picture of your signature'),
      new File(['x'], 'signature.pdf', { type: 'application/pdf' }),
      { applyAccept: false },
    );
    expect(await screen.findByText('Choose a PNG or JPEG picture.')).toBeInTheDocument();
  });

  it.each([
    ['too-small', 'The picture is too small. It must be at least 100 × 30 pixels.'],
    ['unreadable', 'That file could not be read as a picture. Choose another.'],
  ])('says so when the picture is %s', async (status, message) => {
    converted.result = { status };
    open();
    await useUpload();
    await choose(png());
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'The signature that will be stored' })).toBeNull();
  });
});

describe('SignatureDialog: refusals (P10-60)', () => {
  const fieldFailure = (field: string, code: string) =>
    errorBody(400, 'VALIDATION_FAILED', [{ field, code, message: 'x' }]);

  it('puts a wrong password under the password, empties it and keeps the picture', async () => {
    serve(() => fieldFailure('currentPassword', 'PASSWORD_INCORRECT'));
    open();
    draw();
    await typePassword();
    await userEvent.click(saveButton());
    expect((await screen.findAllByText('The password is incorrect.')).length).toBeGreaterThan(0);
    expect(screen.getByLabelText('Current password')).toHaveValue('');
    expect(document.querySelector('canvas')).not.toBeNull();
  });

  it.each([
    ['INVALID_FORMAT', 'The picture could not be used. Use a PNG or JPEG.'],
    ['TOO_LONG', 'The picture is too large. It can be at most 200 KB.'],
    ['OUT_OF_RANGE', 'The picture must be 100 to 2,000 pixels wide and 30 to 1,000 pixels tall.'],
  ])('puts %s under the picture, in plain words', async (code, message) => {
    serve(() => fieldFailure('imageBase64', code));
    open();
    draw();
    await typePassword();
    await userEvent.click(saveButton());
    expect((await screen.findAllByText(message)).length).toBeGreaterThan(0);
  });

  it('says how long to wait after too many attempts, and holds the button back', async () => {
    serve(() => errorBody(429, 'RATE_LIMITED', [], { 'Retry-After': '120' }));
    open();
    draw();
    await typePassword();
    await userEvent.click(saveButton());
    expect(
      await screen.findByText('Please wait 2 minutes before trying again.'),
    ).toBeInTheDocument();
    expect(saveButton()).toHaveAttribute('aria-disabled', 'true');
  });

  it('explains an inactive profile', async () => {
    serve(() => errorBody(422, 'NOT_A_PRACTITIONER'));
    open();
    draw();
    await typePassword();
    await userEvent.click(saveButton());
    expect(
      await screen.findByText(
        'Your practitioner profile is not active, so a signature cannot be stored.',
      ),
    ).toBeInTheDocument();
  });

  it('asks to send it again after two uploads at the same moment', async () => {
    serve(() => errorBody(409, 'CONFLICT'));
    open();
    draw();
    await typePassword();
    await userEvent.click(saveButton());
    expect(await screen.findByText('Send it again.')).toBeInTheDocument();
  });

  it('shows another failure with its request id', async () => {
    serve(() => errorBody(500, 'INTERNAL'));
    open();
    draw();
    await typePassword();
    await userEvent.click(saveButton());
    expect(await screen.findByText(/req-sg/)).toBeInTheDocument();
  });
});

describe('SignatureDialog: nothing is kept (P10-63)', () => {
  it('has no picture and no password when it is opened again', async () => {
    const first = open();
    draw();
    await typePassword();
    first.unmount();
    open();
    expect(screen.getByLabelText('Current password')).toHaveValue('');
    await userEvent.click(saveButton());
    expect(
      (await screen.findAllByText('Draw your signature or choose a picture first.')).length,
    ).toBeGreaterThanOrEqual(1);
  });

  it('writes nothing to browser storage', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    serve();
    open();
    draw();
    await typePassword();
    await userEvent.click(saveButton());
    await screen.findByText('Signature stored.');
    expect(setItem).not.toHaveBeenCalled();
  });
});
