// Phần dùng chung của Giấy chứng nhận (#104): màu theo cấp, con dấu đóng xuống khi đạt, con dấu tròn trên bằng, mã QR.
import QRCode from "qrcode";
import { cx } from "@/components/ui/Card";

/** Cấp 3 vàng kim, Cấp 1 và 2 xanh ngọc. */
export function tone(level: number) {
  const gold = level === 3;
  return {
    gold,
    text: gold ? "text-cert-gold-fg" : "text-cert-teal-fg",
    border: gold ? "border-cert-gold" : "border-cert-teal",
    bg: gold ? "bg-cert-gold" : "bg-cert-teal",
    soft: gold ? "bg-cert-gold/15" : "bg-cert-teal/15",
    glow: gold
      ? "shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-cert-gold)_25%,transparent),0_0_28px_color-mix(in_srgb,var(--color-cert-gold)_20%,transparent)]"
      : "shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-cert-teal)_25%,transparent),0_0_28px_color-mix(in_srgb,var(--color-cert-teal)_20%,transparent)]",
  };
}

/** Mầm cây: biểu tượng của Paper2Pro trên thẻ và bằng. */
export function Sprout({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" className={className}>
      <path d="M12 21V11" />
      <path d="M12 11C12 7 9 5 5 5c0 4 3 6 7 6z" />
      <path d="M12 13c0-3 2.5-5 6-5 0 3.5-2.5 5-6 5z" />
    </svg>
  );
}

/**
 * Con dấu đóng xuống thẻ, màn kết quả khi đạt: cùng kiểu con dấu PHÁ ÁN THÀNH CÔNG của Thám Tử Báo Cáo Tài Chính (viền đôi,
 * chữ in hoa, `animate-game-stamp` đập xuống rồi nghiêng -8 độ). Trang trí, trình đọc màn hình đọc huy hiệu chữ bên cạnh.
 */
export function CertStamp({ level, code, className }: { level: number; code?: string; className?: string }) {
  const t = tone(level);
  return (
    <div aria-hidden className={cx("pointer-events-none z-10", className)}>
      <div className={cx(
        "flex animate-game-stamp flex-col items-center rounded-md border-[3px] border-double px-3 py-1.5 font-black tracking-wider uppercase backdrop-blur-[1px]",
        t.border, t.text, t.gold ? "bg-cert-gold/10" : "bg-cert-teal/10",
      )}>
        <span className="text-center text-sm leading-tight sm:text-base">Đã cấp chứng nhận</span>
        {code && <span className="font-mono text-[11px] font-bold tracking-normal normal-case opacity-90">{code}</span>}
      </div>
    </div>
  );
}

/** Con dấu tròn Paper2Pro Academy ở chân tấm bằng; màu theo `currentColor`. */
export function CertSeal({ year, className }: { year: string; className?: string }) {
  return (
    <svg viewBox="0 0 132 132" role="img" aria-label="Con dấu Paper2Pro Academy" className={className}>
      <defs>
        <path id="cert-seal-arc" d="M66 66 m-46 0 a46 46 0 1 1 92 0 a46 46 0 1 1 -92 0" />
      </defs>
      <circle cx="66" cy="66" r="62" fill="none" stroke="currentColor" strokeWidth="2" />
      <circle cx="66" cy="66" r="57" fill="none" stroke="currentColor" strokeWidth="0.8" strokeDasharray="2 3" />
      <circle cx="66" cy="66" r="34" fill="currentColor" fillOpacity="0.08" stroke="currentColor" strokeWidth="1.2" />
      <text fontSize="10.5" fontWeight="700" letterSpacing="3.2" fill="currentColor">
        <textPath href="#cert-seal-arc" textLength="285" lengthAdjust="spacing">{`PAPER2PRO ACADEMY · XÁC NHẬN · ${year} ·`}</textPath>
      </text>
      <g transform="translate(54 50)" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="M12 26V13" />
        <path d="M12 13C12 8 8.5 5.5 3.5 5.5c0 5 3.5 7.5 8.5 7.5z" />
        <path d="M12 15.5c0-4 3-6.5 7.5-6.5 0 4.5-3 6.5-7.5 6.5z" />
      </g>
    </svg>
  );
}

/** Mã QR dẫn tới trang xác minh: ô tối màu navy trên nền giấy, lề 2 ô để điện thoại quét được. */
export function CertQr({ value, className }: { value: string; className?: string }) {
  const qr = QRCode.create(value, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const size = n + 4;
  let d = "";
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) if (qr.modules.get(y, x)) d += `M${x + 2} ${y + 2}h1v1h-1z`;
  }
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Mã QR xác minh chứng nhận" shapeRendering="crispEdges" className={className}>
      <rect width={size} height={size} className="fill-cert-paper" />
      <path d={d} className="fill-cert-navy" />
    </svg>
  );
}
