// Tab của Sảnh Gieo Hạt (#103), tách khỏi ArcadeLobby (client) để trang server đọc được `?muc=`.
export const LOBBY_TABS = [
  { key: "sanh", label: "Sảnh chơi" },
  { key: "bang-xep-hang", label: "Bảng xếp hạng" },
  { key: "thi-dau", label: "Thi đấu" },
  { key: "doi-qua", label: "Đổi quà" },
  { key: "tui-do", label: "Túi đồ" },
] as const;
export type LobbyTab = (typeof LOBBY_TABS)[number]["key"];

/** Tab từ `?muc=` của URL; giá trị lạ (cả `tro-choi` của bản 5 tab cũ, nay gộp vào Sảnh chơi) thì về Sảnh. */
export function lobbyTabOf(raw: string | string[] | undefined): LobbyTab {
  return LOBBY_TABS.find((t) => t.key === raw)?.key ?? "sanh";
}
