import { useLingui } from '@lingui/react/macro';
import QRCode from 'qrcode';

/** The blank squares a scanner needs around the code. */
const QUIET = 2;

/** One square path per dark module: the drawing is built here, never injected as a string. */
function pathOf(url: string) {
  const { size, data } = QRCode.create(url, { errorCorrectionLevel: 'M' }).modules;
  let d = '';
  for (let index = 0; index < data.length; index += 1) {
    if (data[index]) d += `M${String(index % size)} ${String(Math.floor(index / size))}h1v1h-1z`;
  }
  return { size, d };
}

/**
 * The share link as a QR of about 20 mm, drawn in the browser (PS-13), so a pharmacy can check the paper
 * against what the clinic issued. The link is in the code only; the text names the host.
 */
export function VerificationQr({ url }: { url: string }) {
  const { t } = useLingui();
  if (!URL.canParse(url)) return null;
  const { size, d } = pathOf(url);
  const box = size + QUIET * 2;
  return (
    <div className="flex shrink-0 flex-col items-center text-center">
      <svg
        role="img"
        aria-label={t`QR code to verify this prescription`}
        viewBox={`${String(-QUIET)} ${String(-QUIET)} ${String(box)} ${String(box)}`}
        className="size-[20mm] text-ink"
        fill="currentColor"
        shapeRendering="crispEdges"
      >
        <path d={d} />
      </svg>
      <p>{t`Scan to verify`}</p>
      <p>{new URL(url).host}</p>
    </div>
  );
}
