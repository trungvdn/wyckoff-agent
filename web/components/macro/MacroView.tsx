"use client";

// Trang Vĩ mô Việt Nam / Thế giới (#83, docs/macro.md#giao-diện): thẻ chỉ số, bấm thẻ thì xem biểu đồ của chỉ số đó
// với khoảng thời gian (12 tháng, 3, 5, 10 năm, tất cả, hoặc tháng bắt đầu / kết thúc) và cách xem theo tháng / năm.
// Mọi con số do API tính; trang chỉ mô tả diễn biến, không gắn tốt xấu cho chiều tăng giảm.
import { useEffect, useMemo, useState } from "react";
import { SetStatus } from "@/components/layout/StatusContext";
import { Card, CardHeader, Eyebrow, cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { ApiError, getMacroSeries } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { macroChange, macroNote, macroPeriod, macroPeriodLong, macroValue } from "@/lib/macro";
import type { MacroIndicator, MacroOverview, MacroSeries } from "@/lib/types";
import { MacroChart } from "./MacroChart";

type Mode = "month" | "year";
type PresetId = "1y" | "3y" | "5y" | "10y" | "all";

const PRESETS: { id: PresetId; label: string; months?: number }[] = [
  { id: "1y", label: "12 tháng", months: 12 },
  { id: "3y", label: "3 năm", months: 36 },
  { id: "5y", label: "5 năm", months: 60 },
  { id: "10y", label: "10 năm", months: 120 },
  { id: "all", label: "Tất cả" },
];

const YEAR_AGG = { avg: "bình quân các kỳ trong năm", end: "số cuối năm", sum: "tổng các kỳ trong năm" } as const;

/** Tháng YYYY-MM lùi `months - 1` tháng từ tháng cuối (khoảng gồm cả tháng cuối). */
function monthsBack(last: string, months: number): string {
  const d = new Date(Date.UTC(Number(last.slice(0, 4)), Number(last.slice(5, 7)) - 1, 1));
  d.setUTCMonth(d.getUTCMonth() - (months - 1));
  return d.toISOString().slice(0, 7);
}

function Spark({ values, label }: { values: number[]; label: string }) {
  if (values.length < 2) return null;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 100},${28 - ((v - lo) / span) * 24}`).join(" ");
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" role="img" aria-label={label} className="h-9 w-24 min-w-10 shrink self-center">
      <polyline points={pts} fill="none" className="stroke-macro" strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

function IndicatorCard({ c, selected, onSelect }: { c: MacroIndicator; selected: boolean; onSelect: () => void }) {
  const note = macroNote(c);
  const word = c.freq === "Q" ? "quý" : "tháng";
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cx(
        "flex min-w-0 cursor-pointer flex-col gap-3 rounded-xl border bg-surface p-4 text-left transition-colors sm:p-5",
        selected ? "border-macro ring-1 ring-macro" : "border-line hover:border-line-strong",
      )}
    >
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-semibold text-fg">{c.name}</span>
        {c.latest && <span className="text-xs whitespace-nowrap text-muted">{c.step ? "Hiện hành" : macroPeriodLong(c.latest.period, c.freq)}</span>}
      </span>
      {c.latest ? (
        <>
          <span className="flex items-center justify-between gap-3">
            <span className="flex shrink-0 flex-col gap-1">
              <span className="font-mono text-2xl leading-tight font-semibold whitespace-nowrap tabular-nums">{macroValue(c.latest.value, c.unit)}</span>
              {c.step ? (
                <span className="text-xs text-fg-2">
                  Áp dụng từ {fmtDate(c.latest.period)}
                  {c.change != null && <span className="text-muted"> ({macroChange(c.change, c.change_kind, c.unit)} so với mức trước)</span>}
                </span>
              ) : (
                <span className="text-xs text-fg-2">
                  <span className="font-mono tabular-nums">{macroChange(c.change, c.change_kind, c.unit)}</span>
                  {c.prev && <span className="text-muted"> so với {macroPeriod(c.prev.period, c.freq)}</span>}
                </span>
              )}
            </span>
            <Spark values={c.spark} label={`Diễn biến ${c.spark.length} ${word} gần nhất của ${c.name}`} />
          </span>
          <span className="mt-auto flex flex-col gap-1.5 border-t border-line pt-3">
            <span className="min-h-4 text-xs text-fg-2">{note}</span>
            <span className="text-[11px] text-faint">
              Nguồn: {c.source} · công bố {c.latest.published_est ? "khoảng " : ""}{fmtDate(c.latest.published)}
            </span>
          </span>
        </>
      ) : (
        <span className="text-sm text-muted">Chưa có số liệu</span>
      )}
    </button>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-lg bg-raised px-3 py-2">
      <span className="text-xs text-muted">{label}</span>
      <span className="font-mono text-[15px] font-semibold tabular-nums">{value}</span>
      {sub && <span className="font-mono text-[11px] text-muted tabular-nums">{sub}</span>}
    </div>
  );
}

const toggle = (on: boolean) =>
  cx(
    "h-11 cursor-pointer rounded-md border px-2.5 text-[13px] whitespace-nowrap transition-colors sm:h-8",
    on ? "border-macro bg-raised font-semibold text-fg" : "border-line-strong text-fg-2 hover:border-muted",
  );

function SeriesPanel({ c }: { c: MacroIndicator }) {
  const last = c.latest?.period.slice(0, 7) ?? null;
  const [mode, setMode] = useState<Mode>("month");
  const [preset, setPreset] = useState<PresetId | null>("5y");
  const [range, setRange] = useState<{ start?: string; end?: string }>(() => (last ? { start: monthsBack(last, 60), end: last } : {}));
  const [data, setData] = useState<MacroSeries | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const ctl = new AbortController();
    getMacroSeries(c.key, { mode, ...range }, ctl.signal)
      .then((s) => {
        setData(s);
        setError(null);
      })
      .catch((err: unknown) => {
        if (ctl.signal.aborted) return;
        setError(err instanceof ApiError ? err.message : "Không tải được chuỗi số liệu");
      });
    return () => ctl.abort();
  }, [c.key, mode, range]);

  // Theo năm: khoảng bắt đầu từ tháng 1 để năm đầu đủ kỳ (10 năm = 10 năm dương lịch, gồm năm hiện tại)
  function presetRange(id: PresetId, m: Mode): { start?: string; end?: string } {
    const months = PRESETS.find((p) => p.id === id)?.months;
    if (!months || !last) return {};
    const start = m === "year" ? `${Number(last.slice(0, 4)) - months / 12 + 1}-01` : monthsBack(last, months);
    return { start, end: last };
  }

  function choose(id: PresetId) {
    setPreset(id);
    setRange(presetRange(id, mode));
  }

  function chooseMode(m: Mode) {
    setMode(m);
    if (preset) setRange(presetRange(preset, m));
  }

  function setMonth(which: "start" | "end", value: string) {
    if (!/^\d{4}-\d{2}$/.test(value)) return;
    setPreset(null);
    setRange((r) => ({ ...r, [which]: value }));
  }

  const s = data?.key === c.key ? data : null;
  const freq = c.freq === "Q" ? "Q" : "M";
  const st = s?.stats;
  const period = (p: string) => macroPeriod(p, freq);
  const monthInput = "h-11 rounded-md border border-line-strong bg-surface px-2 font-mono text-[13px] text-fg sm:h-8";

  return (
    <Card labelledBy="macro-chart-h">
      <CardHeader>
        <div className="flex min-w-0 flex-col gap-0.5">
          <Eyebrow id="macro-chart-h">{c.name}</Eyebrow>
          <p className="m-0 text-xs text-muted">{c.desc}</p>
        </div>
        <div role="group" aria-label="Cách xem" className="flex gap-1">
          <button type="button" aria-pressed={mode === "month"} onClick={() => chooseMode("month")} className={toggle(mode === "month")}>
            Theo {c.freq === "Q" ? "quý" : "tháng"}
          </button>
          <button type="button" aria-pressed={mode === "year"} onClick={() => chooseMode("year")} className={toggle(mode === "year")}>
            Theo năm
          </button>
        </div>
      </CardHeader>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div role="group" aria-label="Khoảng thời gian" className="grid grid-cols-5 gap-1 max-sm:w-full sm:flex">
          {PRESETS.map((o) => (
            <button key={o.id} type="button" aria-pressed={preset === o.id} onClick={() => choose(o.id)} className={toggle(preset === o.id)}>
              {o.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
          <label className="flex items-center gap-1.5">
            Từ
            <input type="month" className={monthInput} value={s?.start ?? range.start ?? ""} min={s?.available.first ?? undefined}
              max={s?.available.last ?? undefined} onChange={(e) => setMonth("start", e.target.value)} />
          </label>
          <label className="flex items-center gap-1.5">
            đến
            <input type="month" className={monthInput} value={s?.end ?? range.end ?? ""} min={s?.available.first ?? undefined}
              max={s?.available.last ?? undefined} onChange={(e) => setMonth("end", e.target.value)} />
          </label>
        </div>
      </div>

      {error ? (
        <p role="alert" className="m-0 text-sm text-neg">{error}</p>
      ) : s ? (
        <>
          <MacroChart data={s} />
          {st && (
            <div className="grid grid-cols-2 gap-2 wide:grid-cols-4">
              <Stat label="Kỳ cuối" value={macroValue(st.last.value, s.unit)} sub={period(st.last.period)} />
              <Stat label="Cao nhất" value={macroValue(st.max.value, s.unit)} sub={period(st.max.period)} />
              <Stat label="Thấp nhất" value={macroValue(st.min.value, s.unit)} sub={period(st.min.period)} />
              <Stat label="Thay đổi trong khoảng" value={macroChange(st.change, s.change_kind, s.unit)} sub={`từ ${period(st.first.period)}`} />
            </div>
          )}
          {mode === "year" && (
            <p className="m-0 text-xs text-muted">
              Mỗi năm là {YEAR_AGG[s.year_agg]}, chỉ tính các kỳ nằm trong khoảng đã chọn.
              {st?.partial_excluded && " Cao nhất, thấp nhất và thay đổi chỉ tính năm đủ kỳ."}
            </p>
          )}
        </>
      ) : (
        <Skeleton className="h-[300px] sm:h-[380px]" />
      )}
    </Card>
  );
}

export function MacroView({ data: d }: { data: MacroOverview }) {
  // Mặc định chỉ số đầu tiên có diễn biến (ít nhất hai kỳ): tỷ giá trung tâm mới đồng bộ vài ngày thì chưa có biểu đồ
  const first = useMemo(() => d.indicators.find((c) => c.spark.length > 1) ?? d.indicators.find((c) => c.latest) ?? d.indicators[0], [d]);
  const [key, setKey] = useState(first?.key);
  const selected = d.indicators.find((c) => c.key === key) ?? first;
  const empty = d.indicators.every((c) => !c.latest);
  const title = d.region === "vn" ? "Vĩ mô Việt Nam" : "Thế giới";

  return (
    <main className="flex flex-col gap-4 sm:gap-5">
      <SetStatus kind="ok" text={d.updated ? `Số liệu công bố đến ${fmtDate(d.updated)}` : "Chưa có số liệu vĩ mô"} />
      <h1 className="sr-only">{title}</h1>
      {empty ? (
        <Card>
          <p className="m-0 text-fg-2">Chưa có số liệu vĩ mô trong database.</p>
          <p className="m-0 text-sm text-muted">
            Quản trị viên chạy <code>python scripts/sync_macro.py --backfill 2015</code> để dựng lịch sử (docs/macro.md).
          </p>
        </Card>
      ) : (
        <>
          <section aria-labelledby="macro-cards-h" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="macro-cards-h" className="m-0 text-base font-semibold">Chỉ số chính</h2>
              <span className="text-xs text-muted">Bấm vào một thẻ để xem biểu đồ</span>
            </div>
            {/* sm:max-wide: breakpoint wide (px) đứng trước sm (rem) trong CSS, viết sm:grid-cols-2 thì đè mất 4 cột */}
            <div className="grid grid-cols-1 gap-3 sm:max-wide:grid-cols-2 wide:grid-cols-4">
              {d.indicators.map((c) => (
                <IndicatorCard key={c.key} c={c} selected={c.key === selected?.key} onSelect={() => setKey(c.key)} />
              ))}
            </div>
          </section>
          {selected?.latest && <SeriesPanel key={selected.key} c={selected} />}
        </>
      )}
      <p className="m-0 text-xs text-faint">
        Số liệu từ NHNN, Cục Thống kê, IMF và FRED, chỉ gồm số đã công bố; ngày công bố ghi &ldquo;khoảng&rdquo; là ước tính khi
        dựng lịch sử. Trang chỉ mô tả diễn biến, không phải khuyến nghị đầu tư.
      </p>
    </main>
  );
}
