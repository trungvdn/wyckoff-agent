// Lịch sử Hỏi Agent (#8): nằm trong sessionStorage của tab, mỗi trang cổ phiếu (mã, khung) một khóa.
// Tải lại trang vẫn còn; đóng tab hay Đăng xuất thì mất. Server không lưu câu hỏi, câu trả lời (docs/llm-usage.md).

import type { AskTurn, Timeframe } from "./types";

const PREFIX = "wyckoff:ask:";
/** Số tin nhắn giữ để hiển thị lại; server chỉ dùng 6 lượt gần nhất (MAX_HISTORY). */
const MAX_STORED = 40;
/** Số lượt gửi kèm câu hỏi, khớp `MAX_HISTORY` trong wyckoff/agent/ask.py. */
export const ASK_HISTORY_TURNS = 6;
/** Độ dài tối đa của câu trả lời cũ gửi kèm, khớp `MAX_ANSWER_CHARS` (1.800 ký tự cho ba mã). */
const MAX_ANSWER_CHARS = 1800;

export type StoredMsg =
  | { role: "user"; text: string }
  | { role: "agent"; text: string; sub?: string; symbols?: string[]; template?: boolean };

function key(symbol: string, tf: Timeframe) {
  return `${PREFIX}${symbol}:${tf}`;
}

export function loadAskHistory(symbol: string, tf: Timeframe): StoredMsg[] {
  try {
    const raw = window.sessionStorage.getItem(key(symbol, tf));
    const data: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(data) ? (data.filter((m) => m && typeof m.text === "string" && (m.role === "user" || m.role === "agent")) as StoredMsg[]) : [];
  } catch {
    return []; // trình duyệt chặn sessionStorage hoặc dữ liệu hỏng
  }
}

export function saveAskHistory(symbol: string, tf: Timeframe, msgs: StoredMsg[]) {
  try {
    const k = key(symbol, tf);
    if (msgs.length) window.sessionStorage.setItem(k, JSON.stringify(msgs.slice(-MAX_STORED)));
    else window.sessionStorage.removeItem(k);
  } catch {
    // không lưu được thì lịch sử chỉ còn tới khi tải lại trang
  }
}

export function clearAskHistory() {
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const k = window.sessionStorage.key(i);
      if (k?.startsWith(PREFIX)) keys.push(k);
    }
    keys.forEach((k) => window.sessionStorage.removeItem(k));
  } catch {
    // bỏ qua
  }
}

/** Các cặp hỏi–đáp đã xong (câu hỏi ngay trước một câu trả lời), lấy `ASK_HISTORY_TURNS` cặp gần nhất. */
export function toTurns(msgs: StoredMsg[]): AskTurn[] {
  const turns: AskTurn[] = [];
  for (let i = 1; i < msgs.length; i++) {
    const q = msgs[i - 1];
    const a = msgs[i];
    if (q.role === "user" && a.role === "agent") turns.push({ question: q.text, answer: a.text.slice(0, MAX_ANSWER_CHARS) });
  }
  return turns.slice(-ASK_HISTORY_TURNS);
}
