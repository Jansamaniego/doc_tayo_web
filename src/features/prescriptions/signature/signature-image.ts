/** The API's limits for a signature picture (docs/prescriptions-integration.md, part E). */
export const LIMITS = {
  minWidth: 100,
  maxWidth: 2000,
  minHeight: 30,
  maxHeight: 1000,
  maxBytes: 200 * 1024,
};

export interface Size {
  width: number;
  height: number;
}

/**
 * The size a picture is scaled to so it fits the limits, keeping its shape, or `null` when it is (or
 * becomes) smaller than the least the API takes. A picture that is small is never made bigger.
 */
export function fitSize({ width, height }: Size): Size | null {
  if (width <= 0 || height <= 0) return null;
  const scale = Math.min(1, LIMITS.maxWidth / width, LIMITS.maxHeight / height);
  const fitted =
    scale === 1
      ? { width, height }
      : {
          width: Math.min(LIMITS.maxWidth, Math.round(width * scale)),
          height: Math.min(LIMITS.maxHeight, Math.round(height * scale)),
        };
  return fitted.width >= LIMITS.minWidth && fitted.height >= LIMITS.minHeight ? fitted : null;
}

/** The next size to try when a picture is over the byte limit: three quarters of this one. */
export function smaller({ width, height }: Size): Size | null {
  return fitSize({ width: Math.round(width * 0.75), height: Math.round(height * 0.75) });
}

/** What the API counts: the decoded bytes of a base64 data URL. */
export function bytesOfDataUrl(dataUrl: string): number {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

export type PictureResult =
  | { status: 'ok'; dataUrl: string; width: number; height: number }
  | { status: 'too-small' }
  | { status: 'unreadable' };

/**
 * A PNG made from a chosen picture (PNG or JPEG), scaled into the API's size limits and, if need be,
 * made smaller until it is under the byte limit. Needs a browser (a canvas and a decoder): jsdom has
 * neither, so this is checked in the end-to-end run (M20). The picture is never sent or kept here.
 */
export async function pngFromFile(file: File): Promise<PictureResult> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return { status: 'unreadable' };
  }
  try {
    let size = fitSize({ width: bitmap.width, height: bitmap.height });
    while (size) {
      const canvas = document.createElement('canvas');
      canvas.width = size.width;
      canvas.height = size.height;
      const context = canvas.getContext('2d');
      if (!context) return { status: 'unreadable' };
      context.drawImage(bitmap, 0, 0, size.width, size.height);
      const dataUrl = canvas.toDataURL('image/png');
      if (bytesOfDataUrl(dataUrl) <= LIMITS.maxBytes) {
        return { status: 'ok', dataUrl, width: size.width, height: size.height };
      }
      size = smaller(size);
    }
    return { status: 'too-small' };
  } finally {
    bitmap.close();
  }
}
