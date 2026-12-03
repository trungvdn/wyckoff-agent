"use client";

// Tab Cung cầu & sức mạnh tương đối: sức mạnh cung cầu của xu hướng (engine chấm), Effort vs Result của từng sự kiện
// (khối lượng so với TB20 là nỗ lực, biên độ so với ATR là kết quả), phiên khối lượng đột biến gần đây, và RS so với
// chỉ số chung. Mọi số lấy từ `Analysis`; cách đọc "hấp thụ", "cạn cung" ở bảng Effort vs Result là ngưỡng hiển thị
// giúp đọc nhanh, không phải quy tắc nhận diện của engine. Phần engine chưa tính (No Demand, No Supply, so với VN30,
// nhóm ngành) ghi rõ là chưa có dữ liệu.
import type { ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtDec1, fmtInt, fmtPct, fmtPrice, fmtRatio, fmtVolume } from "@/lib/format";
import type { Analysis, WyckoffEvent } from "@/lib/types";
import { useChartFocus } from "./ChartFocus";
import { byDate, distancePct, KindBadge } from "./wyckoffUi";

const RECENT = 60;      // số phiên xét phiên khối lượng đột biến
const SPIKE = 2;        // ×TB20, ngưỡng hiển thị "đột biến"
const RS_WINDOW = 120;  // số phiên vẽ đường RS

function Panel({ title, aside, children, className }: { title: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-surface p-4", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 text-sm font-semibold">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Unavailable({ children }: { children: ReactNode }) {
  return <p className="m-0 rounded-lg border border-dashed border-line-strong px-3 py-2.5 text-[13px] text-muted">{children}</p>;
}

/** Cách đọc Effort vs Result của một sự kiện (ngưỡng hiển thị). */
function effortRead(e: WyckoffEvent): { text: string; cls: string } | null {
  const v = e.vol_ratio;
  const r = e.spread_atr;
  if (v == null || r == null) return null;
  if (v >= 1.5 && r <= 0.8) return { text: "Nỗ lực lớn, kết quả nhỏ: dấu hiệu hấp thụ", cls: "text-event" };
  if (v >= 1.5 && r >= 1.5) return { text: "Nỗ lực và kết quả cùng lớn: cao trào hoặc đẩy giá", cls: "text-fg" };
  if (v <= 0.8 && r <= 0.8) return { text: "Nỗ lực và kết quả cùng nhỏ: lực bán / mua cạn", cls: "text-pos" };
  if (v <= 0.8 && r >= 1.2) return { text: "Kết quả lớn với nỗ lực nhỏ: thiếu đối ứng", cls: "text-fg-2" };
  return { text: "Nỗ lực và kết quả tương xứng", cls: "text-muted" };
}

function StrengthPanel({ d }: { d: Analysis }) {
  const st = d.stage.strength;
  if (!st) {
    return (
      <Panel title="Sức mạnh cung cầu">
        <Unavailable>Engine chỉ chấm sức mạnh cung cầu khi cổ phiếu đang có xu hướng (Markup hoặc Markdown). Hiện tại: {d.stage.title}.</Unavailable>
      </Panel>
    );
  }
  const up = st.up_volume_pct;
  return (
    <Panel title="Sức mạnh cung cầu" aside={<span className={cx("text-xs font-semibold", st.side === "demand" ? "text-pos" : "text-neg")}>{st.side === "demand" ? "Cầu" : "Cung"} {st.level}</span>}>
      <p className="m-0 text-[15px] font-semibold text-fg">{st.headline}</p>
      {up != null && (
        <div className="flex flex-col gap-1.5">
          <div className="flex justify-between text-xs text-muted">
            <span>KL phiên tăng <span className="font-mono text-pos tabular-nums">{fmtDec1(up)}%</span></span>
            <span>KL phiên giảm <span className="font-mono text-neg tabular-nums">{fmtDec1(100 - up)}%</span></span>
          </div>
          <div className="relative flex h-2 overflow-hidden rounded-full bg-neg/70" role="img" aria-label={`Khối lượng phiên tăng chiếm ${fmtDec1(up)}% trong ${st.window} phiên`}>
            <span className="h-full bg-pos" style={{ width: `${Math.max(0, Math.min(100, up))}%` }} />
            <span aria-hidden="true" className="absolute inset-y-0 left-1/2 w-px bg-bg" />
          </div>
          <span className="text-[11px] text-faint">Trong {fmtInt(st.window)} {d.timeframe === "1W" ? "tuần" : "phiên"} gần nhất; vạch giữa là mốc 50%.</span>
        </div>
      )}
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {st.signals.map((g) => (
          <li key={g.key} className="flex gap-2.5 text-[13px] leading-snug">
            <span aria-hidden="true" className={cx("w-3 flex-none font-semibold", g.points > 0 ? "text-pos" : g.points < 0 ? "text-neg" : "text-muted")}>{g.points > 0 ? "▲" : g.points < 0 ? "▼" : "•"}</span>
            <span className="min-w-0"><span className="font-medium text-fg">{g.title}</span><span className="text-fg-2"> · {g.text}</span></span>
          </li>
        ))}
      </ul>
      {st.correction.active && <p className="m-0 text-[13px] text-fg-2"><span className="text-muted">Nhịp điều chỉnh: </span>{st.correction.verdict}</p>}
    </Panel>
  );
}

function EffortPanel({ d }: { d: Analysis }) {
  const focus = useChartFocus();
  const events = byDate(d.events.filter((e) => e.status !== "rejected")).reverse();
  return (
    <Panel title="Effort vs Result theo sự kiện" aside={<span className="text-xs text-muted">Nỗ lực = KL ×TB20 · Kết quả = biên độ ×ATR</span>}>
      {events.length ? (
        <div className="-mx-4 overflow-x-auto px-4">
          <table className="w-full min-w-[560px] border-collapse text-[13px]">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th scope="col" className="py-1.5 pr-3 font-normal">Sự kiện</th>
                <th scope="col" className="py-1.5 pr-3 font-normal">Ngày</th>
                <th scope="col" className="py-1.5 pr-3 text-right font-normal">Nỗ lực</th>
                <th scope="col" className="py-1.5 pr-3 text-right font-normal">Kết quả</th>
                <th scope="col" className="py-1.5 font-normal">Cách đọc</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => {
                const r = effortRead(e);
                return (
                  <tr key={e.id} className="border-t border-line">
                    <td className="py-2 pr-3">
                      <button type="button" disabled={!focus} onClick={() => focus?.openDetail({ id: e.id, kind: e.kind, date: e.date })} className="cursor-pointer rounded-md hover:brightness-125 disabled:cursor-default" aria-label={`Mở chi tiết ${e.kind} ngày ${fmtDate(e.date)}`}>
                        <KindBadge kind={e.kind} />
                      </button>
                    </td>
                    <td className="py-2 pr-3 font-mono text-xs text-fg-2 tabular-nums">{fmtDate(e.date)}</td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums">{fmtRatio(e.vol_ratio)}×</td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums">{fmtRatio(e.spread_atr)}×</td>
                    <td className={cx("py-2", r?.cls ?? "text-muted")}>{r?.text ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <Unavailable>Chưa có sự kiện thuộc cấu trúc hiện tại để so nỗ lực và kết quả.</Unavailable>
      )}
      <p className="m-0 text-[11px] text-faint">Cách đọc dùng ngưỡng hiển thị (KL ≥ 1,5× hoặc ≤ 0,8× TB20; biên độ ≥ 1,5× hoặc ≤ 0,8× ATR), không phải quy tắc nhận diện của engine.</p>
    </Panel>
  );
}

function SpikePanel({ d }: { d: Analysis }) {
  const from = Math.max(1, d.bars.length - RECENT);
  const spikes = d.bars
    .map((b, i) => ({ b, i }))
    .slice(from)
    .filter(({ b }) => b.vr != null && b.vr >= SPIKE)
    .reverse();
  const eventAt = new Map(d.events.map((e) => [e.date, e]));
  return (
    <Panel title="Phiên khối lượng đột biến" aside={<span className="text-xs text-muted">{fmtInt(RECENT)} phiên gần nhất · ≥ {fmtInt(SPIKE)}× TB20</span>}>
      {spikes.length ? (
        <ul className="m-0 flex list-none flex-col p-0">
          {spikes.map(({ b, i }) => {
            const chg = distancePct(b.c, d.bars[i - 1]?.c);
            const ev = eventAt.get(b.t);
            return (
              <li key={b.t} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-t border-line py-2 text-[13px] first:border-t-0">
                <span className="font-mono text-xs text-fg-2 tabular-nums">{fmtDate(b.t)}</span>
                <span className="flex min-w-0 items-center gap-2">
                  <span className="font-mono tabular-nums">{fmtPrice(b.c)}</span>
                  <span className={cx("font-mono text-xs tabular-nums", chg == null ? "text-muted" : chg > 0 ? "text-pos" : chg < 0 ? "text-neg" : "text-ref")}>{fmtPct(chg)}</span>
                  {ev && <KindBadge kind={ev.kind} />}
                </span>
                <span className="font-mono text-xs text-fg-2 tabular-nums">{fmtVolume(b.v)} · {fmtRatio(b.vr)}×</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <Unavailable>Không có phiên nào khối lượng từ {fmtInt(SPIKE)} lần TB20 trong {fmtInt(RECENT)} phiên gần nhất.</Unavailable>
      )}
    </Panel>
  );
}

/** Đường RS (giá / chỉ số) và đường trung bình của nó, vẽ SVG gọn; màu lấy từ token. */
function RsSpark({ d }: { d: Analysis }) {
  const pts = d.bars.slice(-RS_WINDOW).map((b) => ({ rs: b.rs, ma: b.rs_sma }));
  const vals = pts.flatMap((p) => [p.rs, p.ma]).filter((x): x is number => x != null);
  if (vals.length < 10) return null;
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const W = 320;
  const H = 72;
  const y = (v: number) => (hi === lo ? H / 2 : H - 4 - ((v - lo) / (hi - lo)) * (H - 8));
  const path = (key: "rs" | "ma") => pts.map((p, i) => (p[key] == null ? null : `${(i / (pts.length - 1)) * W},${y(p[key] as number)}`)).filter(Boolean).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-[72px] w-full" role="img" aria-label={`Đường RS ${pts.length} phiên gần nhất so với đường trung bình`}>
      <polyline points={path("ma")} fill="none" strokeWidth="1.25" strokeDasharray="3 3" className="stroke-muted" vectorEffect="non-scaling-stroke" />
      <polyline points={path("rs")} fill="none" strokeWidth="1.75" className="stroke-ema-fast" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function RelativeStrength({ d }: { d: Analysis }) {
  const m = d.market;
  const last = d.bars.at(-1);
  const above = last?.rs != null && last.rs_sma != null ? last.rs > last.rs_sma : null;
  const trend = m ? (m.trend === "uptrend" ? "xu hướng tăng" : m.trend === "downtrend" ? "xu hướng giảm" : "đi ngang") : null;
  return (
    <Panel title="Sức mạnh tương đối (RS)">
      {m ? (
        <>
          <dl className="m-0 grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-0.5 rounded-lg bg-sunken p-3">
              <dt className="text-xs text-muted">RS 60 phiên so với {m.benchmark}</dt>
              <dd className={cx("m-0 font-mono text-lg font-semibold tabular-nums", m.rs_change_60d_pct == null ? "text-muted" : m.rs_change_60d_pct > 0 ? "text-pos" : m.rs_change_60d_pct < 0 ? "text-neg" : "text-ref")}>{fmtPct(m.rs_change_60d_pct)}</dd>
            </div>
            <div className="flex flex-col gap-0.5 rounded-lg bg-sunken p-3">
              <dt className="text-xs text-muted">RS so với đường trung bình</dt>
              <dd className={cx("m-0 text-[15px] font-semibold", above == null ? "text-muted" : above ? "text-pos" : "text-neg")}>{above == null ? "—" : above ? "Trên trung bình" : "Dưới trung bình"}</dd>
            </div>
          </dl>
          <RsSpark d={d} />
          <p className="m-0 text-[13px] text-fg-2">{m.benchmark} đang {trend}. RS = giá đóng cửa / chỉ số; RS tăng nghĩa là cổ phiếu mạnh hơn chỉ số.</p>
          {m.trend === "downtrend" && (m.rs_change_60d_pct ?? 0) > 0 && (
            <p className="m-0 rounded-md border border-event/40 bg-event-soft px-2.5 py-1.5 text-[13px] leading-snug text-fg-2">
              RS dương khi {m.benchmark} giảm chỉ cho biết {d.symbol} giảm ít hơn chỉ số, không có nghĩa cổ phiếu đang tăng hay có xu hướng tăng. Đọc cùng Xu hướng ở Wyckoff Intelligence.
            </p>
          )}
          <div className="flex items-center gap-4 text-[11px] text-muted">
            <span className="flex items-center gap-1.5"><span aria-hidden="true" className="w-4 border-t-2 border-ema-fast" />RS</span>
            <span className="flex items-center gap-1.5"><span aria-hidden="true" className="w-4 border-t-2 border-dashed border-muted" />Trung bình RS</span>
          </div>
        </>
      ) : (
        <Unavailable>Chưa có bối cảnh chỉ số chung cho mã này (máy chủ chạy không kèm dữ liệu VN-Index hoặc mã DEMO).</Unavailable>
      )}
      <Unavailable>So với VN30 và nhóm ngành: chưa có dữ liệu, máy chủ chưa tính RS theo hai chuẩn này.</Unavailable>
    </Panel>
  );
}

export function SupplyDemand({ data: d }: { data: Analysis }) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <StrengthPanel d={d} />
      <RelativeStrength d={d} />
      <EffortPanel d={d} />
      <SpikePanel d={d} />
      <Panel title="Absorption, No Demand, No Supply" className="lg:col-span-2">
        <Unavailable>
          Engine chưa nhận diện riêng các mẫu No Demand, No Supply và Absorption, nên trang không gắn nhãn này cho từng phiên.
          Đọc gián tiếp qua bảng Effort vs Result (nỗ lực lớn, kết quả nhỏ) và các sự kiện Test, ST khối lượng thấp.
        </Unavailable>
      </Panel>
    </div>
  );
}
