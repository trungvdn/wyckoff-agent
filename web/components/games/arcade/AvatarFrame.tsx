// Khung ảnh đại diện và danh hiệu đổi bằng Giọt Sương (#103), dùng ở Bảng Vàng, bảng từng trò, bảng giải nhóm và hộp xem thử. Mã món do server
// trả (`frame`, `honor`; `ArcadeStore.worn`); mã lạ thì chỉ hiện ảnh. Khung vẽ tràn ra ngoài ảnh khoảng 1/3 bề rộng, không đổi chỗ đứng của ảnh.
import type { ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { FRAME, HONOR } from "./art/gifts";

export const FRAME_NAME: Record<string, string> = {
  bull_frame: "Khung Bò Tót Phố Wall", lotus_frame: "Khung Sen Hồng", drum_frame: "Khung Trống Đồng", peach_frame: "Khung Hoa Đào",
};

const Layer = ({ art }: { art: string }) => (
  <svg viewBox="-112 -112 224 224" aria-hidden className="pointer-events-none absolute -inset-[35%] size-[170%] max-w-none" dangerouslySetInnerHTML={{ __html: art }} />
);

export function AvatarFrame({ frame, className, children }: { frame: string | null | undefined; className?: string; children: ReactNode }) {
  const art = frame ? FRAME[frame] : undefined;
  if (!frame || !art) return <span className={cx("inline-grid shrink-0", className)}>{children}</span>;
  return (
    <span className={cx("relative isolate inline-grid shrink-0", className)} title={FRAME_NAME[frame]}>
      <span className="absolute inset-0 -z-10"><Layer art={art.back} /></span>
      {children}
      {art.top && <span className="absolute inset-0"><Layer art={art.top} /></span>}
      <span className="sr-only">{FRAME_NAME[frame]}</span>
    </span>
  );
}

/** Danh hiệu cạnh biệt danh */
export function HonorTag({ honor }: { honor: string | null | undefined }) {
  const t = honor ? HONOR[honor] : undefined;
  if (!t) return null;
  return (
    <span className="inline-flex h-5.5 w-max shrink-0 items-center gap-1 rounded-md px-1.5 text-xs leading-none font-semibold" style={{ background: t.bg, color: t.fg }} title={t.label}>
      <span aria-hidden className="size-3.5 [&>svg]:block [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: t.icon }} />
      {t.label}
    </span>
  );
}
