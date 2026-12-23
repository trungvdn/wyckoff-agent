// Biểu tượng và chú thích của Tín Hiệu Vĩ Mô (#103): bốn thứ tin tức đẩy giá, tám nhóm ngành.
import { Anchor, Building2, Car, CircleDollarSign, Construction, Droplet, Fish, Fuel, Package, Percent, Plane, Shirt, type LucideIcon } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { FACTORS, type BoatId, type FactorIcon } from "@/lib/games/macroSignalCases";

export const FACTOR_ICONS: Record<FactorIcon, LucideIcon> = { rate: Percent, dollar: CircleDollarSign, oil: Droplet, orders: Package };
export const BOAT_ICONS: Record<BoatId, LucideIcon> = {
  realestate: Building2, aviation: Plane, textile: Shirt, oil: Fuel, port: Anchor, steel: Construction, car: Car, seafood: Fish,
};

export function FactorKey({ className }: { className?: string }) {
  return (
    <ul aria-label="Chú thích biểu tượng" className={cx("m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-sm text-fg-2 sm:text-[15px]", className)}>
      {FACTORS.map((f) => {
        const Icon = FACTOR_ICONS[f.icon];
        return <li key={f.icon} className="inline-flex items-center gap-1.5"><Icon className="size-[18px] text-fg" aria-hidden />{f.name}</li>;
      })}
    </ul>
  );
}
