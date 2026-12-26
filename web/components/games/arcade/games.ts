// 11 trò chơi của Sảnh chơi (#103): tên, thời lượng, thưởng và cách ghi kỷ lục. Thưởng tối đa mỗi ván là trần của server (wyckoff/arcade.py:
// PLAY_MAX; Dự Đoán Phiên Mai, Vòng Quay, Bản Lĩnh Vào Lệnh, La Bàn Dòng Tiền chấm ở server), điều kiện Giọt Sương khớp DEW_* cùng file.
import { fmtInt, fmtPct2 } from "@/lib/format";
import { COMPASS_GAME_HREF, COMPOSITE_GAME_HREF, CYCLE_GAME_HREF, DUEL_GAME_HREF, GOVERNOR_GAME_HREF, ORDER_GAME_HREF, PULSE_GAME_HREF, REDFLAG_GAME_HREF, REPLAY_GAME_HREF, SIGNAL_GAME_HREF, VALUATION_GAME_HREF } from "@/lib/market";
import type { GameId, GameStat } from "@/lib/games/arcade";

export type GameInfo = {
  id: GameId; name: string; skill: string; minutes: number; reward: string; href: string;
  record: (s: GameStat) => string | null;
  /** Thử thách Thực chiến: độ khó, nhãn nút và điều kiện nhận 1 tới 3 Giọt Sương */
  challenge?: { level: "Vừa" | "Khó"; cta: string; dew: string };
};

const best = (unit: string, plays: string) => (s: GameStat) => (s.best != null ? `Kỷ lục ${fmtInt(s.best)}${unit}, ${fmtInt(s.plays)} ${plays}` : null);

export const GAMES: GameInfo[] = [
  { id: "order", name: "Thử Thách Bản Lĩnh Vào Lệnh", skill: "Trả thêm hay đứng chờ? Đặt LO, MP đúng lúc.", minutes: 3, reward: "tối đa 90", href: ORDER_GAME_HREF,
    record: best(" điểm", "ván"), challenge: { level: "Vừa", cta: "Ra chợ", dew: "đạt một, hai hoặc cả ba phiên" } },
  { id: "duel", name: "Đấu Trường Nến Mù 1v1", skill: "Cắt lỗ và để lãi chạy khi chưa thấy nến sau.", minutes: 2, reward: "tối đa 20", href: DUEL_GAME_HREF,
    record: (s) => (s.plays ? `Thắng ${fmtInt(s.wins)} trên ${fmtInt(s.plays)} trận` : null), challenge: { level: "Khó", cta: "Tìm đối thủ", dew: "thắng một trong ba bot" } },
  { id: "cycle", name: "Vòng Quay Khủng Hoảng", skill: "Giữ danh mục qua 8 quý của chu kỳ kinh tế.", minutes: 3, reward: "25 mỗi ván", href: CYCLE_GAME_HREF,
    record: (s) => (s.best != null ? `Kỷ lục ${fmtPct2(s.best)}, ${fmtInt(s.plays)} ván` : null), challenge: { level: "Khó", cta: "Vào chu kỳ", dew: "giữ vốn, hơn Chia đều, ít sụt giảm" } },
  { id: "compass", name: "La Bàn Dòng Tiền", skill: "Đọc tin, đoán tiền rời nhóm nào, tới nhóm nào.", minutes: 3, reward: "tối đa 100", href: COMPASS_GAME_HREF,
    record: best(" điểm", "ván"), challenge: { level: "Vừa", cta: "Chơi ngay", dew: "đạt từ 65 điểm" } },
  { id: "pulse", name: "Dự Đoán Phiên Mai", skill: "Gieo 10 hạt theo khả năng của phiên tới.", minutes: 1, reward: "30 mỗi phiên", href: PULSE_GAME_HREF,
    record: (s) => (s.plays ? `${fmtInt(s.plays)} phiếu, hái ${fmtInt(s.seeds)} Hạt Mầm` : null) },
  { id: "replay", name: "Bắt Nhịp Sóng Wyckoff", skill: "Giá vượt biên: đi tiếp hay quay lại?", minutes: 2, reward: "tối đa 50", href: REPLAY_GAME_HREF,
    record: (s) => (s.best != null ? `Xa nhất ${fmtInt(s.best)} m, ${fmtInt(s.plays)} lượt` : null) },
  { id: "redflag", name: "Thám Tử Báo Cáo Tài Chính", skill: "Ghim hai dòng số liệu để đối chất.", minutes: 5, reward: "tối đa 75", href: REDFLAG_GAME_HREF, record: best(" điểm", "lượt") },
  { id: "valuation", name: "Cân Định Giá: Đắt Hay Rẻ?", skill: "Đặt P/E, ROE lên bàn cân cùng ngành.", minutes: 5, reward: "tối đa 60", href: VALUATION_GAME_HREF, record: best(" điểm", "lượt") },
  { id: "governor", name: "Thống Đốc Ngân Hàng", skill: "Gạt cần lãi suất trong 6 quý.", minutes: 4, reward: "tối đa 50", href: GOVERNOR_GAME_HREF, record: best("", "nhiệm kỳ") },
  { id: "signal", name: "Tín Hiệu Vĩ Mô", skill: "Tin này làm ngành nào nổi, ngành nào chìm?", minutes: 4, reward: "tối đa 45", href: SIGNAL_GAME_HREF, record: best(" Hạt Mầm", "ván") },
  { id: "composite", name: "Thám tử Composite Man", skill: "Lần theo SC, AR, ST, Spring trên biểu đồ.", minutes: 4, reward: "tối đa 50", href: COMPOSITE_GAME_HREF, record: best(" Hạt Mầm", "ván") },
];
