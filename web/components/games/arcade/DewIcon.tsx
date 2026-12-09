// Bộ icon tiền tệ của Sảnh Gieo Hạt (#103), cùng ngôn ngữ duotone: khung 24 (hiển thị 20px bằng `size-5`), nét 1,75 bo tròn,
// nền tô cùng màu nét ở độ trong suốt thấp. SeedIcon là cặp lá mầm nảy trên mặt đất (xanh ngọc `--color-seed`, cùng màu các icon Hạt Mầm khác); DewIcon là
// giọt nước pha lê có đường cắt kim cương và một tia sáng (cyan `--color-dew`, hoặc `bright` cho nền tối của ô tiền tệ).
// Chỉ trang trí (aria-hidden); màu đặt bằng `color` nên đổi theo token.
import { cx } from "@/components/ui/Card";

/** Câu giải thích ở mọi tooltip: một nguồn để các nơi hiển thị không lệch nhau. */
export const DEW_HINT = "Tài nguyên quý hiếm dùng để đổi quà. Chỉ nhận được khi vượt qua các Thử thách Ra quyết định Đầu tư chuyên sâu.";
export const SEED_HINT = "Điểm kinh nghiệm: chỉ tăng, không giảm. Kiếm từ tưới cây, nhiệm vụ hằng ngày và các trò chơi. Quyết định cấp bậc và Bảng Vàng.";

const STROKE = 1.75;

/** `inherit`: lấy màu chữ của phần tử cha (ví ở thanh trên cùng, màu theo bộ màu sáng tối) thay cho màu cố định. */
export function SeedIcon({ className, inherit = false }: { className?: string; inherit?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" strokeWidth={STROKE} strokeLinecap="round" strokeLinejoin="round"
      stroke="currentColor" className={cx("shrink-0 overflow-visible", className)} style={inherit ? undefined : { color: "var(--color-seed)" }}>
      {/* mặt đất */}
      <path d="M4 20.25h16" />
      {/* thân */}
      <path d="M12 20.25v-8" />
      {/* hai lá mầm: tô nền bán trong suốt */}
      <path d="M12 12.25C12 8.5 9.4 6 5 6c0 3.9 2.6 6.25 7 6.25Z" fill="currentColor" fillOpacity="0.15" />
      <path d="M12 10.25c0-3.3 2.2-5.75 7-5.75 0 3.6-2.5 5.75-7 5.75Z" fill="currentColor" fillOpacity="0.15" />
    </svg>
  );
}

export function DewIcon({ className, bright = false, inherit = false }: { className?: string; bright?: boolean; inherit?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" strokeWidth={STROKE} strokeLinecap="round" strokeLinejoin="round"
      stroke="currentColor" className={cx("shrink-0 overflow-visible drop-shadow-[0_0_4px_color-mix(in_srgb,currentColor_55%,transparent)]", className)}
      style={inherit ? undefined : { color: bright ? "var(--color-dew-pill)" : "var(--color-dew)" }}>
      {/* giọt nước: tô nền bán trong suốt */}
      <path d="M12 2.75S5.25 9.6 5.25 14.4a6.75 6.75 0 0 0 13.5 0C18.75 9.6 12 2.75 12 2.75Z" fill="currentColor" fillOpacity="0.2" />
      {/* đường cắt kim cương bên trong */}
      <path d="M8.6 13.6h6.8M8.6 13.6 12 19.2l3.4-5.6" strokeOpacity="0.75" />
      {/* tia sáng nhỏ */}
      <path d="M19.5 3.4v2.6M18.2 4.7h2.6" strokeWidth="1.4" />
    </svg>
  );
}
