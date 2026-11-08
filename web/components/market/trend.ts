// Nhãn và màu xu hướng của chỉ số, dùng chung cho trang Thị trường và trang Hôm nay.
import type { TrendKind } from "@/lib/types";

export const INDEX_NAME: Record<string, string> = { VNINDEX: "VN-Index", HNXINDEX: "HNX-Index", UPCOMINDEX: "UPCoM-Index" };

export const TREND: Record<TrendKind, { label: string; chip: string; points: string; summary: (f: string, s: string) => string }> = {
  uptrend: {
    label: "Xu hướng tăng",
    chip: "bg-pos-soft text-pos",
    points: "3 17 10 10 14 14 21 7",
    summary: (f, s) => `Đóng cửa trên ${f}, ${f} trên ${s} và ${f} đang đi lên.`,
  },
  downtrend: {
    label: "Xu hướng giảm",
    chip: "bg-neg-soft text-neg",
    points: "3 7 10 14 14 10 21 17",
    summary: (f, s) => `Đóng cửa dưới ${f}, ${f} dưới ${s} và ${f} đang đi xuống.`,
  },
  sideways: {
    label: "Đi ngang",
    chip: "bg-raised text-fg-2",
    points: "3 12 21 12",
    summary: () => "Chưa đạt đủ điều kiện của xu hướng tăng hoặc giảm.",
  },
};

export const signColor = (x: number | null) => (x == null ? "text-fg" : x < 0 ? "text-neg" : x > 0 ? "text-pos" : "text-fg");
