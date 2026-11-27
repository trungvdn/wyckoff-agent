"use client";

// Thiết lập sẵn quy tắc bán ngay lúc mua (#85, docs/paper-trading.md#quy-tắc-bán): phần mở rộng trong hộp xác nhận lệnh
// Mua, mặc định đóng và không chọn sẵn mức nào. Mỗi hàng chọn tối đa một mức; lệnh được nhận thì form lưu thành quy tắc
// `loss_pct` / `profit_pct` của mã (so với giá vốn thật sau khớp, gồm phí). Giá cạnh từng mức chỉ là ước tính từ giá đặt
// để người dùng hình dung, không làm tròn theo bước giá. Các mức là lựa chọn nhanh, không phải khuyến nghị (mục Nguyên tắc).
import { ChevronRight } from "lucide-react";
import { useId } from "react";
import { cx } from "@/components/ui/Card";
import { fmtBoardPrice } from "@/lib/format";

export const LOSS_PRESETS = [5, 7, 10] as const;
export const PROFIT_PRESETS = [10, 15, 20] as const;

export interface ExitPreset {
  loss: number | null;
  profit: number | null;
}

export const NO_PRESET: ExitPreset = { loss: null, profit: null };

/** Chữ tóm tắt cho dòng "Đã nhận lệnh…": `Cắt lỗ 7%, Chốt lãi 15%`. */
export function presetText(p: ExitPreset): string {
  return [p.loss != null && `Cắt lỗ ${p.loss}%`, p.profit != null && `Chốt lãi ${p.profit}%`].filter(Boolean).join(", ");
}

export function ExitPresets({ base, value, onChange, open, onOpenChange }: {
  /** Giá đặt mua (nghìn đồng) để ước tính mức giá; không có (ATO, ATC chưa có tham chiếu) thì chỉ hiện % */
  base: number | null;
  value: ExitPreset;
  onChange: (v: ExitPreset) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const bodyId = useId();
  const picked = presetText(value);
  const row = (side: "loss" | "profit", label: string, list: readonly number[]) => (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1.5">
      <span className="w-16 flex-none text-muted">{label}</span>
      {list.map((pct) => {
        const on = value[side] === pct;
        const est = base != null ? base * (side === "loss" ? 1 - pct / 100 : 1 + pct / 100) : null;
        return (
          <button key={pct} type="button" aria-pressed={on}
            onClick={() => onChange({ ...value, [side]: on ? null : pct })}
            className={cx("inline-flex cursor-pointer items-baseline gap-1 rounded-full border px-2.5 py-1 transition-colors",
              on ? (side === "loss" ? "border-neg bg-neg-soft text-neg" : "border-pos bg-pos-soft text-pos")
                : "border-line-strong text-fg-2 hover:bg-raised hover:text-fg")}>
            <span className="font-semibold">{side === "loss" ? "-" : "+"}{pct}%</span>
            {est != null && <span className="font-mono text-[11px] tabular-nums opacity-80">≈ {fmtBoardPrice(est)}</span>}
          </button>
        );
      })}
    </div>
  );

  return (
    <section aria-label="Thiết lập sẵn quy tắc bán" className="rounded-lg border border-line text-xs">
      <button type="button" aria-expanded={open} aria-controls={bodyId} onClick={() => onOpenChange(!open)}
        className="flex w-full cursor-pointer items-center gap-1.5 px-3 py-2 text-left">
        <ChevronRight aria-hidden="true" className={cx("size-3.5 flex-none transition-transform", open && "rotate-90")} />
        <span className="font-semibold text-fg">Thiết lập sẵn quy tắc bán (Chốt lãi / Cắt lỗ)</span>
        <span className="ml-auto truncate text-muted">{picked || "Tùy chọn"}</span>
      </button>
      {open && (
        <div id={bodyId} className="flex flex-col gap-2 border-t border-line px-3 py-2.5">
          {row("loss", "Cắt lỗ", LOSS_PRESETS)}
          {row("profit", "Chốt lãi", PROFIT_PRESETS)}
          <p className="m-0 text-faint">
            Các mức chỉ là lựa chọn nhanh, không phải khuyến nghị. Quy tắc so với giá vốn sau khi khớp (gồm phí) nên mức kích
            hoạt có thể lệch chút so với giá ước tính. Hệ thống không tự bán; sửa, xóa ở mục Quy tắc bán của form Bán.
          </p>
        </div>
      )}
    </section>
  );
}
