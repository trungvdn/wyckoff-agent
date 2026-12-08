import Image from "next/image";
import { cx } from "@/components/ui/Card";

type Size = "xs" | "sm" | "md" | "lg";

/** Chiều cao ảnh theo chỗ dùng (px): `xs` ảnh đại diện tin nhắn, `sm` dòng thông báo, `md` cạnh nút chặng ở Hành trình,
 *  `lg` màn hình trống và hộp chúc mừng. Ảnh gốc 384×480 nên rộng = 0,8 × cao. */
const HEIGHTS: Record<Size, number> = { xs: 28, sm: 56, md: 84, lg: 144 };

/** Ảnh linh vật đã tách nền (public/mascot/cao-mam.webp, cắt từ ảnh gốc data/image_2d582ae7.jpg): nền trong suốt nên
 *  đặt được trên cả giao diện Tối và Sáng, không cần lớp hòa trộn. */
export const MASCOT_SRC = "/mascot/cao-mam.webp";
const RATIO = 384 / 480;

/** Linh vật Cáo Mầm của Paper2Pro: cáo trắng đeo kính, mầm hai lá trên đầu, cầm máy tính bảng biểu đồ.
 *  `animate` lơ lửng nhẹ (tắt khi người dùng chọn giảm chuyển động); `speechBubble` hiện bong bóng lời thoại bên cạnh
 *  (`bubbleSide` chọn phía), `tone="dark"` cho nền luôn tối như Hành trình đầu tư. Ảnh mang tính trang trí (`alt=""`),
 *  lời thoại là chữ thật để trình đọc màn hình đọc được. */
export function MamMascot({ size = "md", animate = false, speechBubble, bubbleSide = "right", tone = "auto", className }: {
  size?: Size;
  animate?: boolean;
  speechBubble?: string;
  bubbleSide?: "right" | "top";
  tone?: "auto" | "dark";
  className?: string;
}) {
  const h = HEIGHTS[size];
  const w = Math.round(h * RATIO);
  const bubble = speechBubble ? (
    <span role="status"
      className={cx("relative block max-w-52 rounded-2xl border px-3 py-2 text-[13px] leading-snug font-semibold shadow-lg",
        tone === "dark" ? "border-journey-done/60 bg-brand-bg text-white" : "border-brand/40 bg-raised text-fg",
        bubbleSide === "top" ? "mb-2 w-max max-w-40 text-center" : "ml-2")}>
      {speechBubble}
      {/* Đuôi bong bóng chỉ về phía linh vật */}
      <span aria-hidden="true" className={cx("absolute size-2.5 rotate-45",
        tone === "dark" ? "border-journey-done/60 bg-brand-bg" : "border-brand/40 bg-raised",
        bubbleSide === "top" ? "top-full left-1/2 -translate-x-1/2 -translate-y-1.5 border-r border-b" : "top-1/2 right-full translate-x-1.5 -translate-y-1/2 border-b border-l")} />
    </span>
  ) : null;

  return (
    <span className={cx("inline-flex items-center", bubbleSide === "top" ? "flex-col" : "flex-row", className)}>
      {bubbleSide === "top" && bubble}
      <span className={cx("block flex-none", animate && "motion-safe:animate-mascot-float")}>
        <Image src={MASCOT_SRC} alt="" width={w} height={h} draggable={false}
          className="block max-w-none select-none drop-shadow-[0_8px_16px_var(--color-mascot-glow)]" style={{ width: w, height: h }} />
      </span>
      {bubbleSide === "right" && bubble}
    </span>
  );
}
