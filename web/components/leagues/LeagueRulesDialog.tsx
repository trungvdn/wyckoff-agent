"use client";

// Hộp Chỉnh sửa luật chơi của form Tạo giải nhóm (#102): sửa trên bản nháp, bấm Áp dụng mới đổi form.
import { useState } from "react";
import { Toggle } from "@/components/ui/Toggle";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtInt } from "@/lib/format";
import type { LeagueFormat, LeagueInput, LeagueOptions } from "@/lib/types";
import { Choices, FormDialog, capitalText, formField, formGhost, formPrimary } from "./leagueFormBits";
import { FORMAT_HINT, FORMAT_LABEL } from "./leagueUi";

const MEMBER_CHOICES = [5, 10, 20, 30, 50];
export type LeagueRuleInput = Pick<LeagueInput, "format" | "capital" | "max_weight_pct" | "max_members" | "late_join">;

/** `late`: ngày cuối còn vào muộn được theo lịch đang chọn */
export function LeagueRulesDialog({ value, options, late, onApply, onClose }: {
  value: LeagueRuleInput; options: LeagueOptions; late: string | null; onApply: (v: LeagueRuleInput) => void; onClose: () => void;
}) {
  const [v, setV] = useState(value);
  const set = <K extends keyof LeagueRuleInput>(k: K, x: LeagueRuleInput[K]) => setV((s) => ({ ...s, [k]: x }));
  const members = MEMBER_CHOICES.includes(v.max_members) ? MEMBER_CHOICES : [...MEMBER_CHOICES, v.max_members].sort((a, b) => a - b);
  return (
    <FormDialog title="Chỉnh sửa luật chơi" onClose={onClose} foot={<>
      <button type="button" className={formGhost} onClick={onClose}>Hủy</button>
      <button type="button" className={formPrimary} onClick={() => onApply(v)}>Áp dụng</button>
    </>}>
      <div className="flex flex-col gap-[18px]">
        <div>
          <Choices name="format" label="Cách xếp hạng" cols="grid-cols-2" value={v.format} onChange={(x) => set("format", x)}
            items={(["score", "roi"] as LeagueFormat[]).map((f) => ({ value: f, label: FORMAT_LABEL[f] }))} />
          <p aria-live="polite" className="m-0 mt-2 text-[13px] text-muted tabular-nums">{FORMAT_HINT[v.format]}</p>
        </div>
        <Choices name="capital" label="Vốn ảo mỗi người" cols="grid-cols-3" value={v.capital} onChange={(x) => set("capital", x)}
          items={options.capitals.map((c) => ({ value: c, label: capitalText(c) }))} />
        <Choices name="weight" label="Tỷ trọng tối đa một mã" cols="grid-cols-2 sm:grid-cols-[1fr_1fr_1fr_1.4fr]" value={v.max_weight_pct} onChange={(x) => set("max_weight_pct", x)}
          items={[...options.weights].sort((a, b) => (a ?? 101) - (b ?? 101)).map((w) => ({ value: w, label: w == null ? "Không giới hạn" : `${fmtInt(w)}%` }))} />
        <div className="flex items-center justify-between gap-4">
          <label htmlFor="lf-members" className="font-medium text-fg">Số thành viên tối đa</label>
          <select id="lf-members" value={v.max_members} onChange={(e) => set("max_members", Number(e.target.value))} className={cx(formField, "w-[122px]! flex-none border-line-strong tabular-nums")}>
            {members.map((n) => <option key={n} value={n}>{fmtInt(n)} người</option>)}
          </select>
        </div>
        <Toggle label={<span className="font-medium">Cho phép tham gia muộn</span>} checked={v.late_join} onChange={(x) => set("late_join", x)}
          note={<span className="tabular-nums">{!v.late_join ? "Chỉ tham gia trước khi khai mạc" : late ? `Đến hết phiên ${fmtDate(late)}` : "Đến hết 1/4 số phiên"}</span>} />
      </div>
    </FormDialog>
  );
}
