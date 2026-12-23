// Biểu tượng từng khách của trò Cân Định Giá (#103), theo `id` ở lib/games/valuationCases.ts.
import {
  Anchor, Armchair, Bike, Building2, Clapperboard, Cpu, Crown, Droplets, Factory, FlaskConical, Landmark, Milk, Pill, Plane, Ship, Store,
  TreePalm, Warehouse, Wheat, Wind, Zap, type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  thep: Factory, "phan-mem": Cpu, "nang-luong": Zap, "doi-tau": Ship, "cap-nuoc": Droplets, "ngan-hang": Landmark, "khu-cong-nghiep": Warehouse,
  sua: Milk, "ban-le": Store, duoc: Pill, "hoa-chat": FlaskConical, "nghi-duong": TreePalm, "dinh-song": Crown, "hang-khong": Plane,
  "phan-bon": Wheat, "cang-song": Anchor, go: Armchair, "dien-gio": Wind, "giao-do-an": Bike, "so-sach": Building2, "rap-phim": Clapperboard,
};
export function CompanyIcon({ id, className }: { id: string; className?: string }) {
  const Icon = ICONS[id] ?? Building2;
  return <Icon className={className} aria-hidden />;
}
