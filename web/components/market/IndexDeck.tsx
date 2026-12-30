"use client";

// Dải ba hình dưới biểu đồ của phần Chỉ số (hướng "Biểu đồ tràn ngang", người dùng chọn 30/12/2026): số của phiên, số mã HOSE
// theo mức tăng giảm, mã kéo VN-Index nhiều nhất theo mốc đang so sánh. Số của phiên từ `snap`; cột phân bố đếm từ
// `/api/market/breadth` nên luôn là phiên đã đóng, khác phiên đang hiện thì ghi rõ ngày; điểm đóng góp từ `/api/market/structure`.
import { useMemo, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { Skeleton } from "@/components/ui/Skeleton";
import { shortName } from "@/components/paper/board/boardModel";
import { fmtChangeCell, fmtChangePct, fmtDate, fmtDateShort, fmtDec1, fmtInt, fmtPrice, fmtRatio, fmtShares, fmtVndWords } from "@/lib/format";
import type { BreadthStock, MarketBreadth, MarketImpact, MarketOverview, MarketSessionLiquidity, MarketStructure, MarketWindow } from "@/lib/types";
import { breadthGroups, PanelEmpty, PanelError, tone } from "./parts";
import { SymbolButton } from "./QuickView";
import type { Snapshot } from "./snapshot";
import type { Load } from "./useMarketData";

/** Các khoảng % thay đổi một phiên: nhãn cột, lời đọc, điều kiện, màu. Mỗi mã thuộc đúng một khoảng. */
const BINS: { label: string; words: string; has: (p: number) => boolean; cls: string }[] = [
  { label: "≤ -5%", words: "giảm từ 5%", has: (p) => p <= -5, cls: "bg-neg" },
  { label: "-5…-3", words: "giảm từ 3% đến dưới 5%", has: (p) => p > -5 && p <= -3, cls: "bg-neg/85" },
  { label: "-3…-1", words: "giảm từ 1% đến dưới 3%", has: (p) => p > -3 && p <= -1, cls: "bg-neg/70" },
  { label: "-1…0", words: "giảm dưới 1%", has: (p) => p > -1 && p < 0, cls: "bg-neg/55" },
  { label: "0%", words: "đứng giá", has: (p) => p === 0, cls: "bg-ref/85" },
  { label: "0…1", words: "tăng dưới 1%", has: (p) => p > 0 && p < 1, cls: "bg-pos/55" },
  { label: "1…3", words: "tăng từ 1% đến dưới 3%", has: (p) => p >= 1 && p < 3, cls: "bg-pos/70" },
  { label: "3…5", words: "tăng từ 3% đến dưới 5%", has: (p) => p >= 3 && p < 5, cls: "bg-pos/85" },
  { label: "≥ 5%", words: "tăng từ 5%", has: (p) => p >= 5, cls: "bg-pos" },
];

function Cell({ id, title, side, children }: { id: string; title: ReactNode; side: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex min-h-0 min-w-0 flex-col border-line px-4 pt-2.5 pb-2 max-[960px]:h-60 index-short:pt-1.5 index-short:pb-1.5 sm:px-6 min-[961px]:max-[1200px]:px-4 [&+&]:border-t min-[961px]:[&+&]:border-t-0 min-[961px]:[&+&]:border-l">
      <div className="flex min-h-6 items-center justify-between gap-3">
        <h2 id={id} className="m-0 shrink-0 text-sm font-semibold whitespace-nowrap text-fg tabular-nums">{title}</h2>
        <div className="flex min-w-0 items-center gap-1 text-[13px] text-muted tabular-nums">{side}</div>
      </div>
      {children}
    </section>
  );
}

/** "10.148,1 tỷ đồng" -> số lớn, đơn vị nhỏ (hai hàm định dạng nối bằng dấu cách không ngắt). */
function WithUnit({ text }: { text: string }) {
  const [n, ...unit] = text.split("\u00a0");
  return <>{n}{unit.length > 0 && <span className="text-xs font-medium tracking-normal text-muted"> {unit.join(" ")}</span>}</>;
}

/** Một số của phiên: cột (nhãn, số, dòng phụ) từ 1201px; hẹp hơn thì nhãn trái, số phải. */
function Stat({ label, note, children }: { label: string; note?: string | null; children: ReactNode }) {
  return (
    <div className="flex min-w-0 items-baseline justify-between gap-3 min-[1201px]:flex-col min-[1201px]:justify-start min-[1201px]:gap-0">
      <dt className="text-xs whitespace-nowrap text-muted">{label}</dt>
      <dd className="m-0 text-[15px] font-semibold tracking-tight whitespace-nowrap text-fg tabular-nums min-[1500px]:text-[17px]" title={note ?? undefined}>{children}</dd>
      <dd className="m-0 hidden max-w-full truncate text-xs text-muted tabular-nums min-[1700px]:block index-short:hidden">{note ?? "\u00a0"}</dd>
    </div>
  );
}

function Session({ d, snap, liq, median, valueLoading }: {
  d: MarketOverview; snap: Snapshot; liq: MarketSessionLiquidity["compare"]; median: number | null; valueLoading: boolean;
}) {
  const { l, h, value } = snap;
  const ok = l != null && h != null && value != null;
  const at = ok && h > l ? Math.max(0, Math.min(1, (value - l) / (h - l))) * 100 : 50;
  const end = (label: string, v: number | null) => <span className="text-muted">{label} <b className="font-semibold text-fg">{fmtPrice(v)}</b></span>;
  return (
    <Cell id="phien" title={`Phiên ${fmtDateShort(snap.day)}`} side={<span className="truncate">Mở cửa {fmtPrice(snap.o)}</span>}>
      <div className="flex min-h-0 flex-1 flex-col justify-evenly gap-1">
        <div>
          <div role="img" aria-label={ok ? `Điểm hiện tại ${fmtPrice(value)} giữa thấp nhất ${fmtPrice(l)} và cao nhất ${fmtPrice(h)}` : "Chưa có biên độ phiên"} className="relative h-[3px] rounded-full bg-line-strong">
            {ok && <>
              <span className="absolute inset-y-0 left-0 rounded-full bg-index" style={{ width: `${at}%` }} />
              <span className="absolute top-1/2 size-2.5 -translate-1/2 rounded-full border-2 border-sunken bg-index" style={{ left: `${at}%` }} />
            </>}
          </div>
          <div className="mt-2 flex justify-between gap-3 text-[13px] index-short:mt-1.5 whitespace-nowrap tabular-nums">{end("Thấp", l)}{end("Cao", h)}</div>
        </div>
        <dl className="m-0 grid gap-1 min-[961px]:max-[1200px]:gap-0 min-[1201px]:grid-cols-[repeat(3,auto)] min-[1201px]:justify-between min-[1201px]:gap-3">
          <Stat label="Giá trị" note={valueLoading ? null : snap.value_vnd == null ? "Chưa có số" : snap.value_kind === "estimated" ? "Ước tính" : null}>
            {valueLoading ? <Skeleton className="h-6 w-24" /> : <WithUnit text={fmtVndWords(snap.value_vnd)} />}
          </Stat>
          <Stat label="Khối lượng" note={snap.vol_ratio != null ? `${fmtRatio(snap.vol_ratio)} lần TB ${d.volume_ma_period} phiên` : liq?.ratio_pct != null ? `${fmtDec1(liq.ratio_pct)}% TB cùng giờ` : null}>
            <WithUnit text={fmtShares(snap.volume)} />
          </Stat>
          <Stat label={d.as_of < snap.day ? `Từ đầu năm, tới ${fmtDateShort(d.as_of)}` : "Từ đầu năm"} note={median != null ? `Trung vị ${fmtChangePct(median)}` : null}>
            <span className={d.ytd?.pct != null ? tone(d.ytd.pct) : undefined}>{fmtChangePct(d.ytd?.pct)}</span>
          </Stat>
        </dl>
      </div>
    </Cell>
  );
}

function Spread({ snap, breadth, structure, onRetry }: { snap: Snapshot; breadth: Load<MarketBreadth>; structure: MarketStructure | null; onRetry: () => void }) {
  const b = breadth.data;
  const bins = useMemo(() => {
    const p = (b?.stocks ?? []).filter((x) => x.ex === "HOSE").map((x) => x.p);
    return p.length ? BINS.map((x) => ({ ...x, n: p.filter(x.has).length })) : null;
  }, [b]);
  const max = Math.max(1, ...(bins ?? []).map((x) => x.n));
  // Số đếm của phiên đang hiện (có thể là số trong phiên); chưa có thì lấy cùng phiên với cột và ghi ngày
  const counts = snap.breadth ?? b?.scopes.HOSE ?? null;
  const g = counts ? breadthGroups(counts) : null;
  const old = b?.session_day && b.session_day !== snap.day ? fmtDateShort(b.session_day) : null;
  const rank = structure?.breadth_rank ?? null;
  const health = b?.health ?? null;
  return (
    <Cell id="do-rong"
      title={g ? <><span className="text-pos">{fmtInt(g.up)} tăng</span>, <span className="text-neg">{fmtInt(g.down)} giảm</span>{old && !snap.breadth && <span className="font-normal text-muted"> ({old})</span>}</> : "Độ rộng HOSE"}
      side={old && snap.breadth ? <span className="truncate">Cột: phiên {old}</span> : (
        <>
          <span className="truncate">{rank && `${fmtDec1(rank.above50)}% trên SMA50`}{health && <span className="max-sm:hidden min-[961px]:max-[1200px]:hidden">{rank && " · "}{fmtInt(health.new_highs.length)} đỉnh, {fmtInt(health.new_lows.length)} đáy</span>}</span>
          {health && <HelpTip icon float term="Độ rộng HOSE">Số mã HOSE theo mức thay đổi giá trong phiên, 0% là đứng giá. Trên SMA50: tỷ lệ mã đóng cửa cao hơn trung bình 50 phiên. {fmtInt(health.new_highs.length)} mã lập đỉnh, {fmtInt(health.new_lows.length)} mã lập đáy {fmtInt(health.high_low_sessions)} phiên.</HelpTip>}
        </>
      )}>
      {bins ? (
        <ul className="m-0 grid min-h-0 flex-1 list-none grid-cols-9 gap-1 p-0 pt-1.5 sm:gap-1.5">
          {bins.map((x) => (
            <li key={x.label} title={`${fmtInt(x.n)} mã ${x.words}`} className="flex min-h-0 min-w-0 flex-col text-center">
              <div className="flex min-h-0 flex-1 flex-col justify-end">
                <b className="text-[13px] leading-5 font-semibold text-fg tabular-nums">{fmtInt(x.n)}</b>
                {/* 20px trên cột dành cho số đếm */}
                <span aria-hidden="true" className={cx("min-h-0.5 rounded-t transition-[height] duration-300 motion-reduce:transition-none", x.cls)} style={{ height: `calc((100% - 20px) * ${x.n / max})` }} />
              </div>
              <span aria-hidden="true" className="border-t border-line-strong pt-1 text-xs whitespace-nowrap text-muted tabular-nums max-[1500px]:text-[11px] max-[1500px]:tracking-tight max-sm:tracking-tighter min-[961px]:max-[1200px]:tracking-tighter">{x.label}</span>
              <span className="sr-only">mã {x.words}</span>
            </li>
          ))}
        </ul>
      ) : breadth.loading ? <Skeleton className="mt-2 min-h-0 flex-1" />
        : breadth.error ? <PanelError compact message={breadth.error} onRetry={onRetry} />
        : <PanelEmpty compact>Chưa có số độ rộng của phiên này.</PanelEmpty>}
    </Cell>
  );
}

/** Cột điểm quanh đường 0: cột lên hoặc xuống theo tỷ lệ chung, số ở đầu cột, mã ở phía đối diện. */
function Pull({ rows, stocks }: { rows: MarketImpact[]; stocks: BreadthStock[] }) {
  const names = new Map(stocks.map((x) => [x.s, x.n]));
  const top = Math.max(0, ...rows.map((r) => r.points));
  const span = top - Math.min(0, ...rows.map((r) => r.points)) || 1;
  const zero = (top / span) * 100;
  return (
    <div className="min-h-0 flex-1 py-[18px]">
      <ul className="relative m-0 grid h-full list-none grid-flow-col auto-cols-fr p-0">
        <li aria-hidden="true" className="absolute inset-x-0 h-px bg-line-strong" style={{ top: `${zero}%` }} />
        {rows.map((r) => {
          const up = r.points >= 0;
          const size = (Math.abs(r.points) / span) * 100;
          const name = shortName(names.get(r.s) ?? null);
          return (
            <li key={r.s} title={`${name || r.s}: giá ${fmtChangePct(r.pct)}, ${fmtChangeCell(r.points)} điểm`} className="relative min-w-0">
              <span className="absolute inset-x-0 z-10 flex justify-center" style={up ? { top: `calc(${zero}% + 1px)` } : { bottom: `calc(${100 - zero}% + 1px)` }}>
                <SymbolButton symbol={r.s} className="text-[13px] leading-[18px] no-underline! hover:underline! max-sm:text-xs" />
              </span>
              <span aria-hidden="true" className={cx("absolute left-1/2 min-h-0.5 w-3/5 max-w-14 -translate-x-1/2", up ? "rounded-t bg-pos" : "rounded-b bg-neg")}
                style={up ? { bottom: `${100 - zero}%`, height: `${size}%` } : { top: `${zero}%`, height: `${size}%` }} />
              <span className={cx("absolute inset-x-0 text-center text-xs leading-[18px] font-semibold tabular-nums", tone(r.points))}
                style={up ? { bottom: `${100 - zero + size}%` } : { top: `${zero + size}%` }}>{fmtChangeCell(r.points)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function IndexDeck({ d, snap, structure, breadth, liq, w, onRetry }: {
  d: MarketOverview; snap: Snapshot; structure: Load<MarketStructure>; breadth: Load<MarketBreadth>;
  liq: MarketSessionLiquidity["compare"]; w: MarketWindow | null; onRetry: () => void;
}) {
  const s = structure.data;
  const ytd = s?.windows?.find((x) => x.id === "ytd") ?? null;
  const day = s?.session_day && s.session_day !== snap.day ? `, tới ${fmtDateShort(s.session_day)}` : "";
  const without = w?.without_largest?.at(-1);
  return (
    <div className="grid min-w-0 grid-cols-1 border-t border-line bg-sunken min-[961px]:grid-cols-[minmax(0,0.8fr)_minmax(0,1.1fr)_minmax(0,1.3fr)] min-[961px]:max-[1200px]:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)_minmax(0,1.2fr)]">
      <Session d={d} snap={snap} liq={liq} median={ytd?.median.at(-1) ?? null} valueLoading={snap.value_vnd == null && breadth.loading && !breadth.data} />
      <Spread snap={snap} breadth={breadth} structure={s} onRetry={onRetry} />
      <Cell id="dong-gop" title="Mã kéo VN-Index" side={w && (
        <>
          <span className="truncate">{w.label}{day}{without != null && s?.largest && <span className="max-sm:hidden min-[961px]:max-[1300px]:hidden"> · bỏ {s.largest.s}, chỉ số {fmtChangePct(without)}</span>}</span>
          <HelpTip icon float term="Điểm đóng góp">
            Điểm ước tính theo vốn hóa từ đóng cửa {fmtDate(w.from)}. Cộng {fmtInt(w.n)} mã được {fmtChangeCell(w.estimated)} điểm, VN-Index thực tế thay đổi {fmtChangeCell(w.actual)} điểm.
            {without != null && s?.largest && ` Nếu bỏ ${s.largest.s}, chỉ số thay đổi ${fmtChangePct(without)}.`} Có {fmtDec1(w.down_pct)}% mã HOSE giảm trong kỳ.
          </HelpTip>
        </>
      )}>
        {w ? <Pull rows={[...w.up, ...w.down]} stocks={breadth.data?.stocks ?? []} />
          : structure.loading ? <Skeleton className="mt-2 min-h-0 flex-1" />
          : structure.error ? <PanelError compact message={structure.error} onRetry={onRetry} />
          : <PanelEmpty compact>Chưa đủ dữ liệu cổ phiếu để ước tính đóng góp.</PanelEmpty>}
      </Cell>
    </div>
  );
}
