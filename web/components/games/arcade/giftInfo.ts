// Phần chữ và nhóm của các món ở tab Đổi quà (#103). Tên, mô tả, giá, luật đổi lấy từ server (`STORE` ở wyckoff/arcade.py); ở đây chỉ có câu
// hướng dẫn cách dùng cho hộp đổi, Túi đồ.
import { fmtDaysAhead } from "@/lib/format";
import type { SeedWallet, StoreGroup, StoreItem } from "@/lib/games/arcade";

export type GiftInfo = {
  /** Khi nào có tác dụng, và giữ được bao lâu */
  when: string; life: string;
  /** Đơn vị đếm của món đổi nhiều lần */
  unit?: string; note?: string;
  /** Màu nền khung xem thử, khi khác màu nền tranh */
  tint?: string;
};

const WEAR: GiftInfo = { when: "Bật hoặc tắt trong Túi đồ", life: "Giữ mãi" };
/** Mười hai món bày trên ruộng ở Sảnh chơi, mỗi món một ô trang bị nên bày cùng lúc được; thứ tự này là thứ tự ở mục Trang trí ruộng */
export const DECOR_IDS = ["neu", "lantern", "storks", "bridge", "buffalo", "watch_hut", "water_wheel", "scarecrow", "haystack", "ban_flower", "float_lanterns", "windmill"] as const;
export type DecorId = (typeof DECOR_IDS)[number];
export const isDecor = (id: string): id is DecorId => (DECOR_IDS as readonly string[]).includes(id);

/** Chữ trên nút và trạng thái theo kiểu món: đồ trang trí thì bày và cất, áo thì mặc và cởi, còn lại trang bị và tháo ra */
export function wearWords(id: string) {
  if (isDecor(id)) return { now: "Bày lên ruộng", on: "Bày lên ruộng", off: "Cất đi", isOn: "Đang bày trên ruộng", isOff: "Đang cất" };
  if (id === "ao_dai") return { now: "Mặc ngay", on: "Mặc", off: "Cởi ra", isOn: "Đang mặc", isOff: "Chưa mặc" };
  return { now: "Trang bị ngay", on: "Trang bị", off: "Tháo ra", isOn: "Đang trang bị", isOff: "Chưa trang bị" };
}

const DECOR: GiftInfo = { when: "Bày hoặc cất ở Sảnh chơi, Túi đồ", life: "Giữ mãi" };
const INFO: Record<string, GiftInfo> = {
  ...Object.fromEntries(DECOR_IDS.map((id) => [id, DECOR])), neu: { ...DECOR, life: "Giữ mãi, mùa nào cũng dùng được" },
  ao_dai: { when: "Mặc hoặc cởi trong Túi đồ", life: "Giữ mãi", note: "Áo và khăn đóng thay cho trang phục, mũ, nơ của nhân vật; tóc búi, tóc dựng nằm trong khăn; màu da và huy chương giữ nguyên." },
  magnifier: { when: "Tự dùng khi bấm kính lúp trong vụ án", life: "Không hết hạn", unit: "lượt", tint: "var(--color-art-red-41)" },
  streak_freeze: { when: "Tự kích hoạt khi bạn lỡ đúng một ngày", life: "Không hết hạn, mỗi khiên giữ một ngày", unit: "khiên", tint: "var(--color-art-clay-19)" },
  double_seeds: { when: "Bạn tự chọn lúc kích hoạt", life: "24 giờ từ lúc kích hoạt", unit: "thẻ", tint: "var(--color-art-clay-31)",
    note: "Phần nhân đôi tính vào cấp bậc, không tính vào Bảng Vàng tuần." },
};
export const giftInfo = (it: { id: string; until?: string | null }): GiftInfo =>
  INFO[it.id] ?? (it.until ? { ...WEAR, life: "Giữ mãi, mùa nào cũng dùng được" } : WEAR);

export type GroupId = StoreGroup | "soon";
export const GROUPS: { id: GroupId; chip: string; title: string; lead: string }[] = [
  { id: "use", chip: "Tiện ích", title: "Tiện ích", lead: "Dùng trong trò chơi, đổi được nhiều lần." },
  { id: "tet", chip: "Tết 2027", title: "Quà Tết Đinh Mùi", lead: "" },
  { id: "me", chip: "Hồ sơ", title: "Hồ sơ của bạn", lead: "Người khác thấy trên bảng xếp hạng. Mỗi lúc dùng một khung và một danh hiệu." },
  { id: "land", chip: "Ruộng", title: "Trang trí ruộng", lead: "Bày lên ruộng của bạn ở Sảnh chơi. Xem thử được ngay trên ruộng trước khi đổi." },
  { id: "team", chip: "Giải đấu", title: "Giải đấu và chia sẻ", lead: "Dùng ở giải nhóm và thẻ chia sẻ kết quả." },
  { id: "soon", chip: "Sắp mở", title: "Sắp mở", lead: "Chưa đổi được, giá có thể xem trước." },
];
export const groupOf = (it: StoreItem): GroupId => (it.soon ? "soon" : it.group);
export const isOwned = (it: StoreItem) => it.once && it.owned > 0;
export const canRedeem = (it: StoreItem, dew: number) => !it.soon && !it.ended && !isOwned(it) && dew >= it.price;

/** Ngày sớm nhất đủ giọt, nếu mỗi ngày nhận tối đa: "hôm nay", "ngày mai", "thứ Bảy 26/12". */
export function earliest(price: number, w: SeedWallet): string {
  const later = price - w.dew - Math.max(0, w.dew_cap - w.dew_today);
  return fmtDaysAhead(Math.ceil(Math.max(0, later) / Math.max(1, w.dew_cap)));
}
