"use client";

// Mở đầu trang VN-Index: câu kết luận so chỉ số với cổ phiếu trung vị của HOSE theo mốc đang chọn, ba đường % từ cùng một
// phiên gốc (VN-Index, rổ bỏ mã lớn nhất, trung vị) và các mã tác động nhiều nhất. Mọi số từ `/api/market/structure`
// (phiên đã đóng). Chế độ Kỹ thuật thay phần biểu đồ bằng biểu đồ kỹ thuật có câu kết luận riêng (`technical`).
import { useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtChangeCell, fmtChangePct, fmtDate, fmtDec1, fmtInt, fmtMoveWords } from "@/lib/format";
import type { MarketStructure, MarketWindow } from "@/lib/types";
import { ChartTip, linePath, TipRow } from "./chartKit";
import { PanelEmpty, PanelError, Segmented, niceRange, tone, useSize } from "./parts";
import { SymbolButton } from "./QuickView";
import type { Load } from "./useMarketData";

export type StoryMode = "compare" | "technical";
const H = 400;
const H_SM = 300;
const LABEL_GAP = 36;

function CompareChart({ w, largest }: { w: MarketWindow; largest: string | null }) {
  const { ref, w: W } = useSize<HTMLDivElement>();
  const [at, setAt] = useState<number | null>(null);
  const sm = W < 560;
  const height = sm ? H_SM : H;
  const m = { l: 44, r: sm ? 72 : 136, t: 12, b: 26 };
  const iw = Math.max(1, W - m.l - m.r);
  const ih = height - m.t - m.b;
  const n = w.t.length;
  const all = [...w.index, ...w.median, ...(w.without_largest ?? []), 0];
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const pad = (hi - lo) * 0.05 || 1;
  const X = (i: number) => m.l + (i / (n - 1)) * iw;
  const Y = (v: number) => m.t + ((hi + pad - v) / (hi - lo + 2 * pad)) * ih;
  const series = [
    { id: "index", name: "VN-Index", v: w.index, line: "stroke-fg", dot: "fill-fg", text: "fill-fg", width: 2.5 },
    ...(w.without_largest ? [{ id: "rest", name: sm ? `Bỏ ${largest}` : `VN-Index bỏ ${largest}`, v: w.without_largest, line: "stroke-market-rest", dot: "fill-market-rest", text: "fill-market-rest-fg", width: 2 }] : []),
    { id: "median", name: sm ? "Trung vị" : "Cổ phiếu trung vị", v: w.median, line: "stroke-market-median", dot: "fill-market-median", text: "fill-market-median-fg", width: 2 },
  ];
  // Nhãn cuối đường: giữ thứ tự theo giá trị, đẩy xuống khi chồng, rồi đẩy ngược lên nếu tràn đáy
  const labels = series.map((s) => ({ ...s, last: s.v[n - 1], y: Y(s.v[n - 1]) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < labels.length; i++) labels[i].y = Math.max(labels[i].y, labels[i - 1].y + LABEL_GAP);
  const over = labels[labels.length - 1].y + 18 - (height - 4);
  if (over > 0) {
    labels[labels.length - 1].y -= over;
    for (let i = labels.length - 2; i >= 0; i--) labels[i].y = Math.min(labels[i].y, labels[i + 1].y - LABEL_GAP);
  }
  const months: { i: number; label: string }[] = [];
  for (let i = 1; i < n; i++) {
    if (w.t[i].slice(0, 7) === w.t[i - 1].slice(0, 7)) continue;
    const prev = months.at(-1);
    if ((!prev || X(i) - X(prev.i) > 64) && X(i) < m.l + iw - 18) months.push({ i, label: `${w.t[i].slice(5, 7)}/${w.t[i].slice(0, 4)}` });
  }
  const area = `${linePath(w.index.map((v, i) => [X(i), Y(v)] as const))}${linePath(w.median.map((v, i) => [X(i), Y(v)] as const).reverse()).replace("M", "L")}Z`;
  const move = (e: PointerEvent<SVGRectElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setAt(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width) * (n - 1)))));
  };
  const key = (e: KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    setAt((i) => Math.max(0, Math.min(n - 1, (i ?? n - 1) + step)));
  };
  const summary = series.map((s) => `${s.name} ${fmtChangePct(s.v[n - 1])}`).join(", ");
  return (
    <div ref={ref} className="relative min-w-0" style={{ height }}>
      {W > 0 && (
        <svg width={W} height={height} role="img" tabIndex={0} onKeyDown={key} onBlur={() => setAt(null)}
          aria-label={`Thay đổi từ ${fmtDate(w.from)} tới ${fmtDate(w.t[n - 1])}: ${summary}. Dùng phím mũi tên để xem từng phiên.`}
          className="block overflow-visible rounded-md text-xs tabular-nums focus-visible:outline-2 focus-visible:outline-pos">
          {niceRange(lo, hi, 5).filter((v) => v >= lo - pad && v <= hi + pad).map((v) => (
            <g key={v}>
              <line x1={m.l} x2={m.l + iw} y1={Y(v)} y2={Y(v)} className={v === 0 ? "stroke-line-strong" : "stroke-grid"} />
              <text x={m.l - 9} y={Y(v) + 4} textAnchor="end" className="fill-muted">{fmtInt(v)}%</text>
            </g>
          ))}
          {months.map((x) => <text key={x.i} x={X(x.i)} y={height - 4} textAnchor="middle" className="fill-muted">{x.label}</text>)}
          <path d={area} className="fill-market-median" opacity={0.13} />
          {[...series].reverse().map((s) => (
            <g key={s.id}>
              <path d={linePath(s.v.map((v, i) => [X(i), Y(v)] as const))} fill="none" strokeWidth={s.width} strokeLinejoin="round" className={s.line} />
              <circle cx={X(n - 1)} cy={Y(s.v[n - 1])} r={4} strokeWidth={2} className={cx(s.dot, "stroke-bg")} />
            </g>
          ))}
          {labels.map((s) => (
            <g key={s.id}>
              <text x={m.l + iw + 11} y={s.y} className={cx("font-semibold", s.text)}>{s.name}</text>
              <text x={m.l + iw + 11} y={s.y + 17} className={cx("fill-fg font-semibold", sm ? "text-[13px]" : "text-[15px]")}>{fmtChangePct(s.last)}</text>
            </g>
          ))}
          {at != null && (
            <g>
              <line x1={X(at)} x2={X(at)} y1={m.t} y2={m.t + ih} className="stroke-muted" />
              {series.map((s) => <circle key={s.id} cx={X(at)} cy={Y(s.v[at])} r={4} strokeWidth={2} className={cx(s.dot, "stroke-bg")} />)}
            </g>
          )}
          <rect x={m.l} y={0} width={iw} height={height} fill="transparent" onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)} className="touch-pan-y" />
        </svg>
      )}
      {at != null && W > 0 && (
        <ChartTip x={X(at)} y={m.t} w={W}>
          <span className="font-semibold text-fg">{fmtDate(w.t[at])}</span>
          {series.map((s) => <TipRow key={s.id} label={s.name} value={fmtChangePct(s.v[at])} />)}
        </ChartTip>
      )}
    </div>
  );
}

function Impact({ w }: { w: MarketWindow }) {
  const rows = [...w.up, ...[...w.down].reverse()];
  const max = Math.max(...rows.map((r) => Math.abs(r.points)), 0.1);
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <h3 className="m-0 flex items-center gap-1.5 text-[15px] font-semibold text-fg">
        Mã tác động nhiều nhất, điểm
        <HelpTip term="Mã tác động nhiều nhất" float>Điểm VN-Index mỗi mã cộng hoặc trừ kể từ phiên gốc, ước tính theo vốn hóa tại phiên gốc với số cổ phiếu lưu hành hiện nay. Mã phát hành thêm hoặc chia cổ tức trong kỳ làm số ước tính lệch với chỉ số thật.</HelpTip>
      </h3>
      <ul className="m-0 flex list-none flex-col p-0">
        {rows.map((r) => (
          <li key={r.s} className="grid h-[33px] grid-cols-[48px_minmax(0,1fr)_60px] items-center gap-2.5 text-sm tabular-nums" title={`${r.s} ${fmtChangePct(r.pct)}`}>
            <SymbolButton symbol={r.s} className="justify-self-start" />
            <span aria-hidden="true" className="relative h-full">
              <span className="absolute inset-y-0 left-1/2 w-px bg-line-strong" />
              <span className={cx("absolute top-1/2 h-3 -translate-y-1/2", r.points > 0 ? "left-1/2 rounded-r bg-pos" : "right-1/2 rounded-l bg-neg")}
                style={{ width: `${Math.max(1, (Math.abs(r.points) / max) * 50)}%` }} />
            </span>
            <span className={cx("text-right font-semibold", tone(r.points))}>{fmtChangeCell(r.points)}</span>
          </li>
        ))}
      </ul>
      <p className="m-0 text-[13px] leading-relaxed text-pretty text-muted tabular-nums">
        Tổng ước tính của {fmtInt(w.n)} mã là {fmtChangeCell(w.estimated)} điểm, chỉ số thật thay đổi {fmtChangeCell(w.actual)} điểm.
      </p>
    </div>
  );
}

export function IndexStory({ structure, mode, onMode, tag, onRetry, technical }: {
  structure: Load<MarketStructure>; mode: StoryMode; onMode: (m: StoryMode) => void; tag: ReactNode; onRetry: () => void;
  /** Phần kỹ thuật tự có câu kết luận riêng, nhận nút đổi kiểu biểu đồ để đặt cạnh câu đó */
  technical: (switcher: ReactNode) => ReactNode;
}) {
  const d = structure.data;
  const [picked, setPicked] = useState<MarketWindow["id"] | null>(null);
  const w = d?.windows.find((x) => x.id === picked) ?? d?.windows[0] ?? null;
  const last = w ? w.t.length - 1 : 0;
  const rest = w?.without_largest?.[last] ?? null;
  const switcher = <Segmented label="Kiểu biểu đồ" value={mode} onChange={onMode} options={[{ id: "compare", label: "So với số đông" }, { id: "technical", label: "Biểu đồ kỹ thuật" }]} />;
  const shell = "flex min-w-0 scroll-mt-20 flex-col gap-5 pt-5 sm:pt-8 xl:scroll-mt-36";
  if (mode === "technical") return <section id="chi-so" aria-label="Biểu đồ kỹ thuật VN-Index" className={shell}>{technical(switcher)}</section>;
  return (
    <section id="chi-so" aria-label="VN-Index và cổ phiếu trung vị" className={shell}>
      {w ? (
        <div className="flex flex-col gap-3">
          {/* Giữ hai dòng ở màn rộng để đổi mốc không đẩy biểu đồ */}
          <h2 className="m-0 max-w-[21em] text-[28px] leading-[1.12] font-semibold tracking-[-0.03em] text-balance text-fg tabular-nums sm:min-h-[2.24em] sm:max-wide:text-[38px] wide:text-[48px]">
            {w.id === "year" ? `Qua ${w.label}` : w.label}, VN-Index {fmtMoveWords(w.index[last])}. Cổ phiếu trung vị {fmtMoveWords(w.median[last])}.
          </h2>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <p className="m-0 max-w-[72ch] text-base leading-relaxed text-pretty text-fg-2 tabular-nums sm:text-[17px]">
              {fmtDec1(w.down_pct)}% số mã HOSE giảm giá trong khoảng này.
              {d?.largest && <> Riêng {d.largest.s} chiếm {fmtDec1(d.largest.weight_pct)}% vốn hóa sàn{rest != null ? <>; bỏ mã này ra, phần còn lại {fmtMoveWords(rest)}</> : null}.</>}
            </p>
            <HelpTip term="Cổ phiếu trung vị" float>Xếp mọi mã HOSE theo % thay đổi rồi lấy mã đứng giữa: một nửa số mã tốt hơn, một nửa kém hơn. VN-Index tính theo vốn hóa nên vài mã lớn có thể kéo chỉ số đi khác số đông. Giá đã điều chỉnh cổ tức; tính trên các mã còn niêm yết.</HelpTip>
            {tag}
          </div>
        </div>
      ) : structure.loading ? (
        <div aria-hidden="true" className="flex flex-col gap-3">
          <Skeleton className="h-[94px] max-w-[760px] sm:max-wide:h-[85px] wide:h-[107px]" />
          <Skeleton className="h-[112px] max-w-[700px] sm:h-[55px]" />
        </div>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {w ? (
          <div className="max-w-full overflow-x-auto [scrollbar-width:none] max-sm:[&_button]:px-1.5 max-sm:[&_button]:text-xs">
            <Segmented label="Mốc so sánh" value={w.id} onChange={setPicked}
              options={d!.windows.map((x) => ({ id: x.id, label: x.label, title: `Từ đóng cửa ${fmtDate(x.from)}` }))} />
          </div>
        ) : structure.loading ? <Skeleton className="h-9 w-[345px] max-w-full max-sm:h-11" /> : <span />}
        {switcher}
      </div>
      {w ? (
        <div className="grid grid-cols-1 gap-8 wide:grid-cols-[minmax(0,1fr)_330px] wide:gap-11">
          <CompareChart key={w.id} w={w} largest={d?.largest?.s ?? null} />
          <Impact w={w} />
        </div>
      ) : structure.loading ? (
        <div className="grid grid-cols-1 gap-8 wide:grid-cols-[minmax(0,1fr)_330px] wide:gap-11"><Skeleton className="h-[300px] sm:h-[400px]" /><Skeleton className="h-[340px]" /></div>
      ) : structure.error ? <PanelError message={structure.error} onRetry={onRetry} />
        : <PanelEmpty>Chưa đủ dữ liệu cổ phiếu để so với chỉ số. Bạn vẫn xem được biểu đồ kỹ thuật.</PanelEmpty>}
      {w && <p className="m-0 text-xs text-muted tabular-nums">Đơn vị: % thay đổi so với đóng cửa {fmtDate(w.from)}. Vùng tô là khoảng chênh giữa VN-Index và cổ phiếu trung vị.</p>}
    </section>
  );
}
