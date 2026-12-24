// Huy hiệu 5 cấp bậc của Sảnh Gieo Hạt (#103): hạt giống, mầm hai lá, đào nở hoa, phượng vĩ, cây đa vàng. Mỗi cấp một khung và một
// màu riêng để nhận ra ngay cả ở cỡ 30px; cùng loài với cây mốc trên ruộng (field/scene.ts). Hình ở art/emblems.ts.
import { emblemArt } from "./art/emblems";

export function LevelEmblem({ level, className }: { level: number; className?: string }) {
  const lv = Math.min(5, Math.max(1, Math.round(level)));
  return (
    <svg viewBox="-1 -3 98 101" className={className} role="img" aria-label={`Huy hiệu cấp ${lv}`}
      dangerouslySetInnerHTML={{ __html: emblemArt(lv) }} />
  );
}
