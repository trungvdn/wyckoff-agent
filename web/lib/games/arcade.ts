// Sảnh Gieo Hạt (#103, wyckoff/arcade.py): kiểu dữ liệu của ví Hạt Mầm dùng chung, nhiệm vụ, cửa hàng, Bảng Vàng và
// một kho ví nhỏ ở trình duyệt (`useSeedWallet`) để mọi trò chơi đọc cùng số dư, làm mới sau khi cộng hay đổi Hạt Mầm.
// Số dư, cấp bậc, chuỗi ngày do server tính (docs/games.md#sảnh-gieo-hạt); ở đây chỉ giữ bản sao đã tải.
import { useEffect, useSyncExternalStore } from "react";
import { getSeedWallet, reportGamePlay } from "@/lib/api";

export type GameId = "pulse" | "replay" | "redflag" | "duel" | "cycle" | "valuation" | "governor" | "signal" | "order" | "composite" | "compass";
export type LevelIcon = "seed" | "sprout" | "sapling" | "tree" | "oak";

export type SeedWallet = {
  balance: number; total: number; level: number; title: string; icon: LevelIcon; floor: number;
  next: number | null; next_title: string | null; missing: number; progress_pct: number;
  streak: number; played_today: boolean; items: Record<string, number>; welcome: number;
  /** Giọt Sương: khả dụng (để đổi quà), tổng đã nhận, nhận hôm nay, trần mỗi ngày. Chỉ nhận từ Thử thách Thực chiến. */
  dew: number; dew_total: number; dew_today: number; dew_cap: number;
  /** Tưới Cây Hạt Mầm: hôm nay đã tưới chưa, số Hạt Mầm mỗi lần tưới (một lần mỗi ngày) */
  watered_today: boolean; water_seeds: number;
  levels: { level: number; floor: number; title: string; icon: LevelIcon }[];
};

export type Quest = { id: string; title: string; seeds: number; game: GameId; href: string; done: boolean; claimed: boolean };
export type GameStat = { plays: number; best: number | null; wins: number; seeds: number };
/** Một món trong Túi đồ (`inventory` của lobby): `kind` quyết định nút hành động, `status` cho bộ lọc trạng thái. */
export type InventoryItem = {
  id: string; title: string; body: string;
  kind: "consumable" | "passive" | "timed" | "equip"; slot: string | null;
  owned: number; used: number; status: "ready" | "active" | "depleted";
  /** Món trang bị (khung, danh hiệu, nền thẻ...): đang trang bị hay không; null với món khác */
  equipped: boolean | null;
  /** Món có thời hạn đang hiệu lực: hết hạn lúc nào (ISO có múi giờ); `hours` là thời hạn mỗi lần kích hoạt */
  active_until: string | null; hours: number | null;
};

export type StoreGroup = "use" | "tet" | "me" | "land" | "team";
/** `slot`: ô trang bị (mỗi ô một món một lúc); `until`: ngày cuối còn đổi được của quà theo mùa, `ended` khi đã quá */
export type StoreItem = {
  id: string; title: string; body: string; price: number; qty: number; once: boolean; soon: boolean; owned: number;
  group: StoreGroup; slot: string | null; until: string | null; ended: boolean;
};
/** Sổ Giọt Sương, mới nhất trước: `left` là số còn lại sau dòng đó; `count` là tổng số dòng (`rows` có thể ít hơn) */
export type DewBook = { count: number; rows: { day: string; text: string; amount: number; left: number }[] };
/** `frame`: khung ảnh đại diện đang trang bị (mã món), null khi không có */
/** `machine`: người chơi máy lấp chỗ trống, không có hạng (`rank` null), luôn hiện nhãn "Máy" */
export type BoardRow = { rank: number | null; machine: boolean; name: string; me: boolean; seeds: number; level: number; title: string; streak: number; frame: string | null };

/** Một dòng của danh sách loại bảng theo trò chơi (`unit`: "điểm", "%" hoặc "phiếu đúng"). */
export type GameBoardInfo = { game: GameId; name: string; unit: string; players: number };
export type GameBoardRow = { rank: number | null; machine: boolean; name: string; me: boolean; best: number; plays: number; wins: number; level: number; title: string; streak: number; frame: string | null };
export type GameBoard = { game: GameId; name: string; unit: string; players: number; rows: GameBoardRow[] };

/** Rương Quà hôm nay: mở được (`ready`) khi đã nhận thưởng mọi nhiệm vụ, nhận một lần mỗi ngày */
export type Chest = { seeds: number; ready: boolean; claimed: boolean };

export type ArcadeLobby = {
  wallet: SeedWallet; quests: Quest[]; chest: Chest; stats: Record<GameId, GameStat>; store: StoreItem[]; inventory: InventoryItem[];
  /** Món đang đặt làm mục tiêu; sổ giọt; số giọt mỗi Thử thách đã cho hôm nay */
  goal: string | null; dew_book: DewBook; dew_games_today: Record<string, number>;
  board: { from: string; rows: BoardRow[] }; game_boards: GameBoardInfo[];
  /** Trò sắp ra mắt người dùng đã bấm Nhắc tôi (mã trong SOON_GAMES của wyckoff/arcade.py) */
  reminders: string[];
};

/** Lý do ván Thử thách không có (đủ) Giọt Sương: chưa đạt bậc, trò này hôm nay đã nhận, đủ trần ngày, gửi trùng */
export type DewNote = "not_met" | "game_done" | "day_cap" | "duplicate";
export type PlayResult = { seeds: number; /** Hạt Mầm cộng thêm nhờ Thẻ Nhân Đôi */ bonus?: number; dew: number; dew_note: DewNote | null; capped: boolean; duplicate: boolean; daily_plays: number; wallet: SeedWallet };

// ---------------------------------------------------------------- kho ví dùng chung

let current: SeedWallet | null = null;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

/** Đặt ví mới nhận từ API (sau khi chơi, nhận thưởng, đổi quà) cho mọi nơi đang hiển thị. */
export function setSeedWallet(w: SeedWallet) {
  current = w;
  emit();
}

/** Tải lại ví từ server; nhiều nơi gọi cùng lúc thì dùng chung một lượt tải. */
export function refreshSeedWallet(): Promise<void> {
  loading ??= getSeedWallet()
    .then(setSeedWallet)
    .catch(() => {})
    .finally(() => {
      loading = null;
    });
  return loading;
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Ví Hạt Mầm hiện tại (null khi chưa tải). Lần đầu dùng thì tự tải. */
export function useSeedWallet(): SeedWallet | null {
  const w = useSyncExternalStore(subscribe, () => current, () => null);
  useEffect(() => {
    if (!current) void refreshSeedWallet();
  }, []);
  return w;
}

/** Mã ván ngẫu nhiên: gửi lại cùng ván không cộng hai lần. */
export const newPlayRef = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

/** Gửi kết quả một ván lên ví chung; lỗi mạng thì trả null (ván vẫn hiển thị kết quả, không cộng Hạt Mầm). */
export async function reportPlay(play: { game: "replay" | "redflag" | "duel" | "valuation" | "governor" | "signal" | "composite"; ref: string; score: number | null; won: boolean; seeds: number; detail?: Record<string, unknown> }): Promise<PlayResult | null> {
  try {
    const r = await reportGamePlay({ ...play, detail: play.detail ?? {} });
    setSeedWallet(r.wallet);
    return r;
  } catch {
    return null;
  }
}
