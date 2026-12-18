// Trạng thái phiên và độ tươi của số liệu chỉ số cho thanh chỉ số và trang VN-Index. Ngày giao dịch hay nghỉ lễ do server
// quyết (`session_status` của `/api/market/indices-intraday` theo config/holidays.yaml); ở đây chỉ chia khung giờ trong
// ngày theo giờ Việt Nam (HOSE: ATO 9:00–9:15, liên tục, nghỉ trưa 11:30–13:00, ATC 14:30–14:45, đóng cửa 15:00).
import type { MarketIndexCard, MarketIndices } from "./types";

export type SessionPhase = "pre" | "ato" | "continuous" | "lunch" | "atc" | "post" | "closed";
/** Trạng thái hiển thị: kết hợp khung giờ với độ tươi của số liệu và lỗi kết nối. */
export type FeedState = "live" | "lunch" | "pre" | "closed" | "delayed" | "offline" | "loading";

/** Số phút từ 0:00 theo giờ Việt Nam. */
export function vnMinutes(now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(now);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return h * 60 + m;
}

export function sessionPhase(live: boolean, now: Date = new Date()): SessionPhase {
  if (!live) return "closed";
  const t = vnMinutes(now);
  if (t < 9 * 60) return "pre";
  if (t < 9 * 60 + 15) return "ato";
  if (t < 11 * 60 + 30) return "continuous";
  if (t < 13 * 60) return "lunch";
  if (t < 14 * 60 + 30) return "continuous";
  if (t < 14 * 60 + 45) return "atc";
  if (t < 15 * 60) return "post";
  return "closed";
}

/** Số phút trễ của số liệu trong phiên: giờ ảnh chụp realtime, hoặc điểm 5 phút cuối của REST. Không xác định thì null. */
export function lagMinutes(card: MarketIndexCard | undefined, bucket: number, now: Date = new Date()): number | null {
  if (!card) return null;
  if (card.source === "realtime" && card.updated) return Math.max(0, (now.getTime() - Date.parse(card.updated)) / 60_000);
  const last = card.points.at(-1)?.t;
  if (!last) return null;
  const [h, m] = last.split(":").map(Number);
  return Math.max(0, vnMinutes(now) - (h * 60 + m + bucket));
}

/** Trễ quá ngưỡng này (phút, trong lúc khớp lệnh liên tục) thì báo "Dữ liệu trễ", không hiện chấm xanh. */
export const DELAY_MIN = { realtime: 3, rest: 12 } as const;

export function feedState(data: MarketIndices | null, failed: boolean, now: Date = new Date()): FeedState {
  if (!data) return failed ? "offline" : "loading";
  const phase = sessionPhase(data.session_status === "live", now);
  if (failed && phase !== "closed") return "offline";
  if (phase === "closed" || phase === "post") return "closed";
  if (phase === "pre") return "pre";
  if (phase === "lunch") return "lunch";
  const card = data.indices.find((c) => c.id === "VNINDEX");
  if (!card || card.stale || card.previous_session) return "delayed";
  const lag = lagMinutes(card, data.bucket_minutes, now);
  if (lag != null && lag > DELAY_MIN[card.source]) return "delayed";
  return "live";
}

export const FEED_LABEL: Record<FeedState, string> = {
  live: "Đang giao dịch",
  lunch: "Nghỉ trưa",
  pre: "Chưa mở cửa",
  closed: "Đã đóng cửa",
  delayed: "Dữ liệu trễ",
  offline: "Mất kết nối",
  loading: "Đang tải",
};

/** Lớp màu chấm trạng thái: chỉ xanh khi số liệu đang tươi trong phiên. */
export const FEED_DOT: Record<FeedState, string> = {
  live: "bg-pos motion-safe:animate-blink",
  lunch: "bg-ref",
  pre: "bg-faint",
  closed: "bg-faint",
  delayed: "bg-notice-warn",
  offline: "bg-neg",
  loading: "bg-faint",
};
