import QRCode from "qrcode";

/** Vẽ mã QR bằng SVG: ô tối màu `bg`, nền sáng `fg` (token), có lề trắng 2 ô để ứng dụng ngân hàng quét được. */
export function QrCode({ value, label, className }: { value: string; label: string; className?: string }) {
  const qr = QRCode.create(value, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const quiet = 2;
  const size = n + quiet * 2;
  let d = "";
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (qr.modules.get(y, x)) d += `M${x + quiet} ${y + quiet}h1v1h-1z`;
    }
  }
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges" className={className}>
      <rect width={size} height={size} className="fill-fg" />
      <path d={d} className="fill-bg" />
    </svg>
  );
}
