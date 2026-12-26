"use client";

// Giai đoạn theo ngành: mỗi ngành một thanh chia theo số mã từng giai đoạn, kèm sức mạnh so với VN-Index. Ghi số mã chứ không
// ghi % vì có ngành chỉ 5, 6 mã. Người dùng chọn cách sắp; đây không phải xếp hạng (docs/wyckoff-overview.md#tỷ-lệ-giai-đoạn).
import { useMemo, useState } from "react";
import { UpgradeLink } from "@/components/billing/UpgradeLink";
import { Seg } from "@/components/reading/bits";
import { cx } from "@/components/ui/Card";
import { fmtChange, fmtInt } from "@/lib/format";
import type { Scope } from "@/lib/overview";
import { sortSectors, type SectorSort, type WyckoffBreadth } from "@/lib/stageBreadth";

const STAGES = [
  { name: "Accumulation", legend: "Accumulation, Re-accumulation", bg: "bg-event" },
  { name: "Markup", legend: "Markup", bg: "bg-pos" },
  { name: "Distribution", legend: "Distribution, Re-distribution", bg: "bg-overview-dist" },
  { name: "Markdown", legend: "Markdown", bg: "bg-neg" },
  { name: "Chưa phân định", legend: "Chưa phân định", bg: "bg-faint" },
] as const;
const SORTS: { id: SectorSort; label: string }[] = [{ id: "rs60", label: "RS 60" }, { id: "rs20", label: "RS 20" }, { id: "markdown", label: "% Markdown" }, { id: "count", label: "Số mã" }];
const tone = (v: number | null) => (v == null ? "text-muted" : v > 0 ? "text-pos" : v < 0 ? "text-neg" : "text-ref");

export function SectorStages({ data, scope }: { data: WyckoffBreadth; scope: Scope }) {
  const [sort, setSort] = useState<SectorSort>("rs60");
  const rows = useMemo(() => sortSectors(data.sectors ?? [], scope, sort), [data.sectors, scope, sort]);
  const th = "border-b border-line py-1.5 text-xs font-medium text-muted", td = "border-b border-grid py-1.5";
  // Màn hẹp chỉ đủ chỗ một cột số: cột đang sắp, sắp theo % Markdown thì RS 60
  const narrow = sort === "markdown" ? "rs60" : sort;
  const count = narrow !== "count" && "max-sm:hidden", rs60 = narrow !== "rs60" && "max-sm:hidden", rs20 = narrow !== "rs20" && "max-sm:hidden";
  const sorted = (id: SectorSort) => (sort === id ? "descending" as const : undefined);
  return (
    <section id="nganh" aria-labelledby="sector-h" className="min-w-0 scroll-mt-20 xl:scroll-mt-32">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div className="min-w-0">
          <h2 id="sector-h" className="m-0 text-[17px] font-semibold">Giai đoạn theo ngành</h2>
          {!data.locked && (
            <p className="mt-1 mb-0 max-w-[76ch] text-[13.5px] text-fg-2 tabular-nums">
              Số trong thanh là số mã ở từng giai đoạn{scope === "liquid" && <>, chỉ tính mã giao dịch từ {fmtInt(data.liquid_bn)} tỷ đồng mỗi phiên</>}. RS là chênh lệch với VN-Index qua 60 và 20 phiên, điểm %, tính trên mọi mã của ngành.
            </p>
          )}
        </div>
        {!data.locked && rows.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
            <span aria-hidden="true" className="text-[13px] text-muted">Sắp theo</span>
            <Seg label="Sắp ngành theo" value={sort} onChange={setSort} options={SORTS} />
          </div>
        )}
      </div>
      {data.locked ? (
        <p className="mt-3 mb-0 max-w-[72ch] rounded-lg bg-sunken px-3.5 py-3 text-[13.5px] text-fg-2">Gói đầy đủ cho biết mỗi ngành có bao nhiêu mã ở từng giai đoạn. <UpgradeLink variant="link">Xem các gói</UpgradeLink></p>
      ) : !rows.length ? (
        <p className="mt-3 mb-0 text-[13.5px] text-fg-2">Chưa có mã nào trong phạm vi đang xem.{scope === "liquid" && " Chọn Tất cả ở đầu trang để mở rộng."}</p>
      ) : (
        <>
          <ul className="mt-3 mb-2 flex list-none flex-wrap gap-x-5 gap-y-1 p-0 text-[13px] text-fg-2">
            {STAGES.map((s) => <li key={s.name} className="flex items-center gap-1.5"><span aria-hidden="true" className={cx("size-2.5 rounded-[3px]", s.bg)} />{s.legend}</li>)}
          </ul>
          <table className="w-full table-fixed border-collapse text-sm tabular-nums">
            <thead>
              <tr>
                <th scope="col" className={cx(th, "w-[33%] text-left sm:w-[210px]")}>Ngành</th>
                <th scope="col" aria-sort={sorted("count")} className={cx(th, "w-[52px] text-right sm:w-[64px]", count)}>Số mã</th>
                <th scope="col" className={cx(th, "pl-3 text-left sm:pl-6")}>Giai đoạn</th>
                <th scope="col" aria-sort={sorted("rs60")} className={cx(th, "w-[62px] text-right sm:w-[84px]", rs60)}>RS 60</th>
                <th scope="col" aria-sort={sorted("rs20")} className={cx(th, "w-[62px] text-right sm:w-[84px]", rs20)}>RS 20</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="transition-colors hover:bg-sunken">
                  <th scope="row" className={cx(td, "text-left text-[13.5px] leading-snug font-normal text-fg")}>{r.label}</th>
                  <td className={cx(td, "text-right text-fg-2", count)}>{fmtInt(r.count[scope])}</td>
                  <td className={cx(td, "pl-3 sm:pl-6")}>
                    <div role="img" aria-label={STAGES.flatMap((s, i) => (r.stages[scope][i] ? [`${s.name} ${fmtInt(r.stages[scope][i])} mã`] : [])).join(", ")} className="flex h-5 gap-0.5">
                      {STAGES.map((s, i) => r.stages[scope][i] > 0 && (
                        <span key={s.name} title={`${s.name}: ${fmtInt(r.stages[scope][i])} mã`} style={{ flex: `${r.stages[scope][i]} 1 0` }}
                          className={cx("min-w-[15px] rounded-[3px] text-center text-[11px] leading-5 font-semibold text-bg", s.bg)}>{fmtInt(r.stages[scope][i])}</span>
                      ))}
                    </div>
                  </td>
                  <td className={cx(td, "text-right", tone(r.rs60), rs60)}>{fmtChange(r.rs60)}</td>
                  <td className={cx(td, "text-right", tone(r.rs20), rs20)}>{fmtChange(r.rs20)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
