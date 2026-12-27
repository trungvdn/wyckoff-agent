"use client";

// Nhóm ngành ở Tổng quan Vĩ mô Việt Nam (docs/macro.md#vĩ-mô-20): những ngành đang có ít nhất một yếu tố vĩ mô vượt ngưỡng,
// mỗi ngành một dòng gồm yếu tố, chiều tác động và lý do. Lấy nguyên các ô của tab Tác động (wyckoff/macro_impact.py), cùng
// một lần tải (`impact:`). Không gộp nhiều yếu tố thành một điểm, giữ thứ tự ngành cố định của API: không phải xếp hạng.
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { getMacroImpact } from "@/lib/api";
import { useOnce, type Effect, type ImpactData } from "@/lib/macroLab";
import { EffectMark, LIVE_EFFECTS } from "../story/effects";
import { LINK } from "../story/kit";

const RANK: Effect[] = ["support", "pressure", "mixed"];

export function SectorPulse({ stamp, onSector, onAll, rid }: { stamp: string; onSector: (factor: string, sector: string) => void; onAll: () => void; rid: string }) {
  const { data, error, retry } = useOnce(`impact:${stamp}`, getMacroImpact);
  return (
    <section aria-labelledby={`${rid}-sec-h`} className="flex min-w-0 flex-col rounded-xl bg-surface p-5 max-sm:p-4">
      <h2 id={`${rid}-sec-h`} className="m-0 text-lg leading-snug font-semibold text-fg">Đang chạm tới nhóm ngành nào</h2>
      {error ? (
        <div role="alert" className="flex min-h-[320px] flex-1 flex-col items-center justify-center gap-3 text-center">
          <p className="m-0 text-sm text-fg-2">Không tải được tác động tới ngành. {error}</p><Button onClick={retry}>Thử lại</Button>
        </div>
      ) : !data ? (
        <div role="status" aria-label="Đang tải tác động tới ngành" className="mt-3 flex min-h-[563px] flex-1 flex-col gap-4 max-sm:min-h-[631px] wide:min-h-[584px]">
          <Skeleton className="h-5 w-56 max-w-full" />
          {Array.from({ length: 7 }, (_, i) => <Skeleton key={i} className="h-11" />)}
          <Skeleton className="mt-auto h-20" />
        </div>
      ) : <Body d={data} onSector={onSector} onAll={onAll} />}
    </section>
  );
}

function Body({ d, onSector, onAll }: { d: ImpactData; onSector: (factor: string, sector: string) => void; onAll: () => void }) {
  const rows = d.sectors.map((s) => ({
    s, hits: d.factors.filter((f) => s.cells[f.key] && LIVE_EFFECTS.has(s.cells[f.key].effect)).map((f) => ({ f, c: s.cells[f.key] }))
      .sort((a, b) => RANK.indexOf(a.c.effect) - RANK.indexOf(b.c.effect)),
  }));
  const on = rows.filter((r) => r.hits.length), off = rows.length - on.length;
  const waiting = d.factors.filter((f) => f.state === "stale" || f.state === "empty").map((f) => f.name);
  const used = RANK.filter((e) => on.some((r) => r.hits.some((h) => h.c.effect === e)));
  return (
    <>
      <ul aria-hidden="true" className="m-0 mt-1.5 flex min-h-6 list-none flex-wrap items-center gap-x-4 gap-y-1 p-0 text-[13px] text-muted">
        {used.map((e) => <li key={e} className="flex items-center gap-1.5"><EffectMark effect={e} small />{d.labels[e]}</li>)}
      </ul>
      {on.length ? (
        <ul className="m-0 mt-2 list-none p-0">
          {on.map(({ s, hits }) => (
            <li key={s.key} className="border-t border-line">
              <button type="button" onClick={() => onSector(hits[0].f.key, s.key)}
                className="-mx-2 flex w-[calc(100%+1rem)] cursor-pointer flex-col gap-0.5 rounded px-2 py-2 text-left transition-colors duration-150 hover:bg-raised focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-macro">
                <span className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <span className="text-[15px] leading-6 font-semibold text-fg">{s.name}</span>
                  <span className="flex flex-wrap gap-x-3 gap-y-1">
                    {hits.map(({ f, c }) => (
                      <span key={f.key} className="flex items-center gap-1.5 text-[13px] leading-6 text-fg-2"><EffectMark effect={c.effect} small />{f.name}<span className="sr-only">: {d.labels[c.effect]}.</span></span>
                    ))}
                  </span>
                </span>
                {hits.map(({ f, c }) => <span key={f.key} className="text-[13px] leading-snug text-muted">{hits.length > 1 && <span className="text-fg-2">{f.name}: </span>}{c.why}</span>)}
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="m-0 mt-2 grid min-h-[240px] flex-1 place-items-center rounded-lg bg-sunken px-6 text-center text-sm text-muted">Chưa có yếu tố nào vượt ngưỡng để nêu tác động tới ngành.</p>}
      <div className="mt-auto flex flex-col gap-1 border-t border-line pt-3">
        <p className="m-0 text-[13px] leading-relaxed text-muted">
          {off > 0 && `${off} nhóm còn lại chưa có yếu tố vượt ngưỡng${waiting.length ? ` hoặc đang chờ số mới (${waiting.join(", ")})` : ""}. `}
          Cơ chế thường gặp, không phải khuyến nghị mua bán.
        </p>
        <button type="button" onClick={onAll} className={LINK + " w-fit"}>Xem chuỗi tác động <ArrowRight aria-hidden="true" className="size-4" /></button>
      </div>
    </>
  );
}
