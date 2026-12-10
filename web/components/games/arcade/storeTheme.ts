// Độ hiếm và màu chủ đề của vật phẩm Sảnh Gieo Hạt (#103), dùng chung cho tab Đổi quà (`SeedStore`) và Túi đồ
// (`InventoryTab`). Class viết đủ để Tailwind quét.
// Độ hiếm vật phẩm (Item Rarity): Common (tiện ích, xanh ngọc), Epic (tím, xanh lơ), Legendary (vàng). Class viết đủ để Tailwind quét.
export type Tier = "utility" | "epic" | "legendary";
export type Rarity = { tier: Tier; label: string; wash: string; glow: string; ink: string; border: string; hover: string; bar: string };
const UTILITY: Rarity = { tier: "utility", label: "Tiện ích", wash: "from-pos/25 via-pos/8 to-surface", glow: "bg-pos/45", ink: "text-pos", border: "border-pos/30", hover: "hover:border-pos hover:shadow-[0_0_28px_-6px_var(--color-pos)]", bar: "bg-pos" };
const EPIC: Rarity = { tier: "epic", label: "Epic", wash: "from-ceiling/30 via-ceiling/10 to-surface", glow: "bg-ceiling/45", ink: "text-ceiling", border: "border-ceiling/35", hover: "hover:border-ceiling hover:shadow-[0_0_28px_-6px_var(--color-ceiling)]", bar: "bg-ceiling" };
const LEGENDARY: Rarity = { tier: "legendary", label: "Huyền thoại", wash: "from-medal-gold/35 via-medal-gold/10 to-surface", glow: "bg-medal-gold/50", ink: "text-medal-gold", border: "border-medal-gold/40", hover: "hover:border-medal-gold hover:shadow-[0_0_32px_-6px_var(--color-medal-gold)]", bar: "bg-medal-gold" };
export const RARITY: Record<string, Rarity> = {
  magnifier: UTILITY,
  streak_freeze: UTILITY,
  double_seeds: EPIC,
  whale_radar: { ...EPIC, wash: "from-floor/30 via-ceiling/10 to-surface", glow: "bg-floor/45", ink: "text-floor", border: "border-floor/35", hover: "hover:border-floor hover:shadow-[0_0_28px_-6px_var(--color-floor)]", bar: "bg-floor" },
  bull_frame: LEGENDARY,
  vip_ticket: EPIC,
  case_study: { ...EPIC, wash: "from-floor/30 via-ceiling/10 to-surface", glow: "bg-floor/45", ink: "text-floor", border: "border-floor/35", hover: "hover:border-floor hover:shadow-[0_0_28px_-6px_var(--color-floor)]", bar: "bg-floor" },
  founder_badge: LEGENDARY,
};
export const DEFAULT_RARITY = RARITY.magnifier;
