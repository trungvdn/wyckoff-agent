// Câu chữ của Đấu Trường Nến Mù (#103): tên lựa chọn, đai, lý do của hệ thống (mã lý do do server trả).
import type { Belt, Pick } from "@/lib/games/duelNet";
import type { SystemWhy } from "@/lib/games/duel";

export const PICK_WORDS: Record<Pick, { name: string; hint: string; short: string }> = {
  O: { name: "Đứng ngoài", hint: "Chờ hiệp sau", short: "" },
  N: { name: "Vào, lưới gần", hint: "Mua nhiều, dễ ngã", short: "Gần" },
  F: { name: "Vào, lưới xa", hint: "Mua ít, khó ngã", short: "Xa" },
  H: { name: "Giữ lưới", hint: "Để giá có chỗ thở", short: "Giữ" },
  U: { name: "Kéo lưới lên", hint: "Giữ lãi, dễ ngã hơn", short: "Kéo" },
  X: { name: "Bán hết", hint: "Về đất an toàn", short: "Bán" },
};

export const BELT_WORDS: Record<Belt, { name: string; miss: string }> = {
  knife: { name: "Không bắt dao rơi", miss: "vào lúc giá ở nửa dưới và nền đang dốc xuống" },
  reentry: { name: "Ngã thì nghỉ một hiệp", miss: "vừa ngã đã nhảy vào lại" },
  early: { name: "Không bán non", miss: "bán khi lãi còn mỏng" },
};

export const SYSTEM_WORDS: Record<SystemWhy, string> = {
  enter: "Giá ở nửa trên của 20 nến và nền giá đang dốc lên: vào, đặt lưới gần.",
  pull: "Lãi đã rất dày: kéo lưới lên để giữ phần lãi.",
  hold: "Để yên lưới cho lãi chạy. Kéo sát quá thì chỉ một nhịp rung là ngã.",
  last: "Hiệp cuối: không mở lượt mới.",
  down: "Nền giá đang dốc xuống: đứng ngoài.",
  flat: "Nền giá đi ngang: đứng ngoài.",
  low: "Giá đang ở nửa dưới của 20 nến: đứng ngoài.",
};
