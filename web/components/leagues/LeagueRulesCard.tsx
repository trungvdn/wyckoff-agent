"use client";

// Luật của giải nhóm ở cột phải; "Cách tính điểm" mở hộp giải thích ba phần của Paper2Pro Score (docs/private-league.md).
import { BookOpen, ChevronRight } from "lucide-react";
import { useState } from "react";
import { monthHead, monthPanel, monthTitle } from "@/components/contests/contestUi";
import { Modal } from "@/components/paper/portfolio/parts";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtInt, fmtPct2, fmtVnd } from "@/lib/format";
import type { LeagueItem, LeaguePart, LeagueRace } from "@/lib/types";
import { PARTS } from "./race/parts";

const HOW: Record<LeaguePart, string> = {
  return: "Bằng VN-Index được 25 điểm. Mỗi điểm phần trăm chênh lệch tương ứng 2,5 điểm, giới hạn từ 0 đến 50.",
  risk: "Giảm đều từ 30 về 0 khi mức sụt giảm lớn nhất tăng từ 0% lên 20%.",
  discipline: "Tỷ lệ lần đã bán trong hai phiên sau khi quy tắc bán tự đặt đạt. Chưa có lần nào được 10 điểm.",
};
const more = "inline-flex min-h-10 cursor-pointer items-center gap-1.5 text-[13px] font-medium whitespace-nowrap text-pos hover:text-pos-hover focus-visible:outline-2 focus-visible:outline-pos";

export function LeagueRulesCard({ lg, race, onEdit }: { lg: LeagueItem; race: LeagueRace | null; onEdit?: () => void }) {
  const [open, setOpen] = useState(false);
  const score = lg.format === "score";
  const index = race?.index[race.index.length - 1];
  const rows: [string, string][] = [
    ["Thời gian", `${fmtDate(lg.start_day)} – ${fmtDate(lg.end_day)}`],
    ["Vốn giả lập", fmtVnd(lg.capital)],
    ["Tối đa mỗi mã", lg.max_weight_pct == null ? "Không giới hạn" : `${fmtInt(lg.max_weight_pct)}% tổng tài sản`],
    ["Hạn tham gia", lg.late_join_sessions > 0 ? `Hết phiên ${fmtInt(lg.late_join_sessions)}` : "Trước phiên đầu"],
    ["Giới hạn", `${fmtInt(lg.max_members)} thành viên`],
  ];
  return (
    <section aria-labelledby="league-rules-h" className={cx(monthPanel, "min-w-0")}>
      <div className={monthHead}>
        <h2 id="league-rules-h" className={monthTitle}><BookOpen className="size-[17px] text-muted sm:size-[19px]" strokeWidth={1.8} aria-hidden="true" />Luật giải</h2>
        <span className="flex items-center gap-4">
          {onEdit && <button type="button" onClick={onEdit} className={more}>Sửa luật</button>}
          <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)} className={more}>{score ? "Cách tính điểm" : "Cách xếp hạng"}<ChevronRight className="size-[15px]" aria-hidden="true" /></button>
        </span>
      </div>
      <dl className="m-0 px-4 pb-4 text-[13px] sm:px-5">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-baseline justify-between gap-4 py-1.5"><dt className="text-muted">{k}</dt><dd className="m-0 text-right font-medium tabular-nums">{v}</dd></div>
        ))}
      </dl>
      {open && (
        <Modal title={score ? "Cách tính điểm" : "Cách xếp hạng"} onClose={() => setOpen(false)}>
          {score ? (
            <>
              <dl className="m-0 flex flex-col gap-3.5 leading-relaxed">
                {PARTS.map((p) => <div key={p.key}><dt className={cx("font-semibold", p.fg)}>{p.name} · {fmtInt(p.max)} điểm</dt><dd className="m-0 text-fg-2">{HOW[p.key]}</dd></div>)}
              </dl>
              <p className="m-0 border-t border-line pt-3 text-muted">Bằng điểm thì sụt giảm thấp hơn đứng trên, rồi tới người vào giải trước.</p>
            </>
          ) : <p className="m-0 leading-relaxed text-fg-2">Xếp theo ROI, bằng ROI thì sụt giảm thấp hơn đứng trên.</p>}
          <p className="m-0 text-muted">Cập nhật sau mỗi phiên. Giải nhóm không có phần thưởng.
            {index && race && <span className="tabular-nums"> VN-Index từ đầu giải tới {fmtDate(race.sessions[index.s - 1])}: {fmtPct2(index.roi_pct)}.</span>}
          </p>
        </Modal>
      )}
    </section>
  );
}
