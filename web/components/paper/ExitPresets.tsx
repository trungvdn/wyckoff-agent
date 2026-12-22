"use client";

// Quy tắc bán đặt kèm lệnh Mua (#85, docs/paper-trading.md#quy-tắc-bán): hai hàng nút ở phiếu lệnh, mặc định thu gọn,
// không chọn sẵn mức nào; thu gọn khi đã chọn thì mức đã chọn vẫn hiện ở hàng tiêu đề.
// Mỗi hàng chọn tối đa một mức; lệnh được nhận thì phiếu lưu thành quy tắc `loss_pct` / `profit_pct` của mã (so với giá vốn
// thật sau khớp, gồm phí). Các mức là lựa chọn nhanh, không phải khuyến nghị (mục Nguyên tắc); hệ thống không tự bán.
import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";

const LOSS_PRESETS = [5, 7, 10] as const;
const PROFIT_PRESETS = [10, 15, 20] as const;

export interface ExitPreset {
  loss: number | null;
  profit: number | null;
}

export const NO_PRESET: ExitPreset = { loss: null, profit: null };

/** Chữ tóm tắt cho dòng "Đã nhận lệnh…": `Chốt lỗ 7%, Chốt lãi 15%`. */
export function presetText(p: ExitPreset): string {
  return [p.loss != null && `Chốt lỗ ${p.loss}%`, p.profit != null && `Chốt lãi ${p.profit}%`].filter(Boolean).join(", ");
}

export function ExitPresets({ value, onChange }: { value: ExitPreset; onChange: (v: ExitPreset) => void }) {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const chosen = presetText(value);
  const row = (side: "loss" | "profit", label: string, list: readonly number[]) => (
    <div role="group" aria-label={label} className="grid grid-cols-[62px_repeat(3,minmax(0,1fr))] items-center gap-1.5">
      <span className="text-muted">{label}</span>
      {list.map((pct) => {
        const on = value[side] === pct;
        return (
          <button key={pct} type="button" aria-pressed={on} onClick={() => onChange({ ...value, [side]: on ? null : pct })}
            className={cx("h-[26px] cursor-pointer rounded-md border font-mono tabular-nums transition-colors short:h-6 max-wide:h-9",
              on ? (side === "loss" ? "border-neg bg-neg-soft font-semibold text-neg" : "border-pos bg-pos-soft font-semibold text-pos")
                : "border-line-strong text-fg-2 hover:border-muted hover:text-fg")}>
            {side === "loss" ? "-" : "+"}{pct}%
          </button>
        );
      })}
    </div>
  );
  return (
    <section aria-label="Quy tắc bán kèm lệnh" className="flex flex-col gap-1.5 text-xs">
      <div className="flex items-center gap-1 text-muted">
        <button type="button" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen((v) => !v)}
          className="-ml-1 flex min-h-6 cursor-pointer items-center gap-1 rounded px-1 text-fg-2 transition-colors hover:text-fg focus-visible:outline-2 focus-visible:outline-pos max-wide:min-h-9">
          <ChevronDown aria-hidden="true" className={cx("size-3.5 flex-none transition-transform motion-reduce:transition-none", !open && "-rotate-90")} />
          <span>Quy tắc bán kèm lệnh<span className={cx(!open && chosen && "sr-only")}> (tùy chọn)</span></span>
        </button>
        <HelpTip term="Quy tắc bán kèm lệnh" float>
          Các mức chỉ là lựa chọn nhanh, không phải khuyến nghị. Quy tắc so với giá vốn sau khi khớp (gồm phí). Hệ thống chỉ báo khi
          quy tắc đạt, không tự bán; sửa, xóa ở tab Quy tắc bán.
        </HelpTip>
        {/* Cùng hàng tiêu đề nên chọn, bỏ chọn hay đổi mã không làm bảng tính tiền bên dưới nhích */}
        {!open && chosen && (
          <span className="ml-auto flex gap-2 font-mono font-semibold whitespace-nowrap tabular-nums">
            <span className="sr-only">Đang chọn: {chosen}</span>
            {value.loss != null && <span aria-hidden="true" className="text-neg">-{value.loss}%</span>}
            {value.profit != null && <span aria-hidden="true" className="text-pos">+{value.profit}%</span>}
          </span>
        )}
      </div>
      <div id={bodyId} hidden={!open} className={cx("flex-col gap-1.5", open && "flex")}>
        {row("loss", "Chốt lỗ", LOSS_PRESETS)}
        {row("profit", "Chốt lãi", PROFIT_PRESETS)}
      </div>
    </section>
  );
}
