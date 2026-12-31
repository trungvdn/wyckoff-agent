// Dữ liệu cột cho các biểu đồ của khung Quản trị: Tổng quan và trang chi tiết dùng chung một cách dựng.
import { addDays, countByDay, daySeries, type DayValue } from "@/lib/admin";
import { fmtCompactVnd, fmtDate, fmtDateShort, fmtInt, fmtNum2, fmtUsd, fmtVnd } from "@/lib/format";
import type { AdminData } from "@/lib/types";
import type { Bar } from "./ui";

export type ChartSpec = { bars: Bar[]; now: string; format: (v: number) => string; tick: (v: number) => string; whole?: boolean; label: string; empty: string };

const DAYS = 30;

/** Nhãn trục cách nhau 5 ngày, tính từ cột cuối để cột cuối luôn có nhãn. */
const dayBars = (days: DayValue[]): Bar[] =>
  days.map((d, i) => ({ key: d.day, value: d.value, axis: i % 5 === (days.length - 1) % 5 ? fmtDateShort(d.day) : "", full: fmtDate(d.day) }));

export const signupChart = (data: AdminData): ChartSpec => ({
  bars: dayBars(daySeries(addDays(data.today, 1 - DAYS), DAYS, countByDay(data.users.map((u) => u.created)))),
  now: data.today, whole: true, format: (v) => `${fmtInt(v)} tài khoản mới`, tick: fmtInt,
  label: "Tài khoản mới theo ngày, 30 ngày gần nhất", empty: "Chưa có tài khoản mới trong 30 ngày.",
});

export const planEndChart = (data: AdminData): ChartSpec => ({
  bars: dayBars(daySeries(data.today, DAYS, countByDay(data.users.map((u) => u.plan.end)))),
  now: data.today, whole: true, format: (v) => `${fmtInt(v)} gói hết hạn`, tick: fmtInt,
  label: "Gói sẽ hết hạn theo ngày, 30 ngày tới", empty: "Không có gói nào hết hạn trong 30 ngày tới.",
});

export const revenueChart = (data: AdminData): ChartSpec => ({
  bars: [...data.revenue.months].reverse().map((m) => {
    const month = `${m.month.slice(5)}/${m.month.slice(0, 4)}`;
    return { key: m.month, value: m.amount, axis: m.month.slice(5), full: `Tháng ${month}, ${fmtInt(m.orders)} đơn` };
  }),
  now: data.revenue.months[0]?.month ?? "", format: fmtVnd, tick: (v) => (v ? fmtCompactVnd(v, true) : "0"),
  label: "Doanh thu 12 tháng",
  empty: data.gateway === "sandbox" ? "Chưa có doanh thu thật. Đơn qua cổng giả lập được đếm riêng ở cột Thử." : "Chưa có đơn nào được thanh toán trong 12 tháng.",
});

export const costChart = (data: AdminData): ChartSpec => ({
  bars: dayBars(daySeries(addDays(data.today, 1 - DAYS), DAYS, new Map(data.usage.days.map((d) => [d.key.slice(0, 10), d.cost_usd])))),
  now: data.today, format: fmtUsd, tick: (v) => (v ? `${v < 0.1 ? fmtUsd(v).replace(" USD", "") : fmtNum2(v)} $` : "0"),
  label: "Chi phí Agent theo ngày, 30 ngày gần nhất", empty: "Chưa có lượt gọi LLM nào phát sinh chi phí.",
});
