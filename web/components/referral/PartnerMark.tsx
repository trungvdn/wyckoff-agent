// Biểu tượng công ty chứng khoán trong hộp Chuyển sang tài khoản thật (#87): chữ cái đầu của mã vẽ bằng nét SVG, màu
// theo `brand` trong config/partners.yaml. Đây là chữ cái cách điệu, không phải logo chính thức của CTCK; có file logo
// do đối tác cấp thì thay ở đây. Màu đến từ API (dữ liệu), không viết mã hex trong component.
import { cx } from "@/components/ui/Card";
import type { Partner } from "@/lib/types";

// Nét chữ trong khung 40×40; chữ chưa có nét riêng thì vẽ bằng <text>
const GLYPHS: Record<string, string> = {
  V: "M12 12.5 L20 28 L28 12.5",
  D: "M14 12 H19.5 A8 8 0 0 1 19.5 28 H14 Z",
};

export function PartnerMark({ partner, className }: { partner: Partner; className?: string }) {
  const letter = partner.code.slice(0, 1).toUpperCase();
  const brand = partner.brand;
  const path = GLYPHS[letter];
  return (
    <span
      aria-hidden="true"
      className={cx(
        "grid size-10 shrink-0 place-items-center overflow-hidden rounded-xl border",
        // Không có màu thương hiệu: nền trầm theo token
        !brand && "border-line-strong bg-fg/5 text-fg",
        brand && !brand.border && "border-transparent",
        className,
      )}
      style={brand ? { backgroundColor: brand.bg, color: brand.fg, borderColor: brand.border } : undefined}
    >
      <svg viewBox="0 0 40 40" className="size-10">
        {path ? (
          <path d={path} fill="none" stroke="currentColor" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <text x="20" y="26" textAnchor="middle" fontSize="16" fontWeight="700" fill="currentColor">{letter}</text>
        )}
      </svg>
    </span>
  );
}
