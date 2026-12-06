// Biểu tượng cây theo 5 cấp bậc của ví Hạt Mầm (#103, wyckoff/arcade.py::LEVELS).
import { Bean, Leaf, Sprout, TreeDeciduous, TreePine, type LucideIcon } from "lucide-react";
import type { LevelIcon } from "@/lib/games/arcade";

export const LEVEL_ICON: Record<LevelIcon, LucideIcon> = {
  seed: Bean, sprout: Sprout, sapling: Leaf, tree: TreePine, oak: TreeDeciduous,
};
