"use client";

// Tab Đa khung thời gian: so cấu trúc Wyckoff của khung tuần và khung ngày (khung đang xem lấy từ trang, khung còn lại gọi
// `/api/analysis/{mã}?tf=` khi mở tab lần đầu). Khung 4 giờ máy chủ chưa phân tích nên ghi "Chưa hỗ trợ", không giả lập.
// Mức đồng thuận chỉ so hướng của nhãn giai đoạn engine trả (Markup tăng, Markdown giảm, trong range đi ngang). Mỗi cột
// đọc mô hình thống nhất (`modelOf`) của khung đó; phần Kết luận ghi khung đồng thuận, khung lệch, khung chi phối (khung
// lớn hơn, quy ước đọc đa khung của Wyckoff) và tín hiệu đang chờ xác nhận ở từng khung.
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { ApiError, getAnalysis } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { symbolHref } from "@/lib/market";
import type { Analysis, Timeframe } from "@/lib/types";
import { DIRECTION_LABEL, isMetric, modelOf, TONE_TEXT, type Metric, type Unavailable } from "./insight";
import { currentRange, rangeStructure } from "./wyckoffUi";

type Load = { status: "loading" } | { status: "ok"; data: Analysis } | { status: "error"; message: string };

const TF_NAME: Record<Timeframe, string> = { "1W": "Tuần", "1D": "Ngày" };
const TF_ROLE: Record<Timeframe, string> = { "1W": "Khung lớn", "1D": "Khung trung gian" };

const ROWS: { label: string; get: (d: Analysis) => Metric | Unavailable | null }[] = [
  { label: "Giai đoạn, pha", get: (d) => modelOf(d).metrics.phase },
  { label: "Xu hướng", get: (d) => modelOf(d).metrics.trend },
  {
    label: "Cấu trúc range",
    get: (d) => {
      const cr = currentRange(d);
      if (!cr) return null;
      const st = rangeStructure(cr.range, d.stage_segments);
      return { value: st?.label ?? `TR#${cr.range.id}`, sub: cr.current ? "Range hiện tại" : "Range gần nhất (đã rời)", tone: "none", hint: "Nhãn cấu trúc của range" };
    },
  },
  { label: "Chất lượng cấu trúc", get: (d) => modelOf(d).metrics.quality },
  { label: "Sự kiện mới nhất", get: (d) => modelOf(d).metrics.event },
  { label: "Độ tin cậy", get: (d) => modelOf(d).metrics.confidence },
  { label: "Rủi ro cấu trúc", get: (d) => modelOf(d).metrics.risk },
];

function Cell({ m }: { m: Metric | Unavailable | null }) {
  if (!m) return <span className="text-[13px] text-faint">—</span>;
  if (!isMetric(m)) return <span className="flex flex-col"><span className="text-[13px] text-faint">Không chấm</span><span className="text-xs text-muted">{m.na}</span></span>;
  return (
    <span className="flex min-w-0 flex-col" title={m.hint}>
      <span className={cx("truncate text-[13px] font-semibold", TONE_TEXT[m.tone])}>{m.value}</span>
      {m.sub && <span className="truncate text-xs text-muted">{m.sub}</span>}
      {m.note && <span className="text-[11px] text-event">{m.note}</span>}
    </span>
  );
}

function Column({ tf, state, current, symbol }: { tf: Timeframe; state: Load; current: boolean; symbol: string }) {
  let body: ReactNode;
  if (state.status === "loading") {
    body = <div className="flex flex-col gap-3">{ROWS.map((r) => <Skeleton key={r.label} className="h-9" />)}</div>;
  } else if (state.status === "error") {
    body = <p role="alert" className="m-0 rounded-lg border border-dashed border-neg/50 px-3 py-2.5 text-[13px] text-fg-2">Không tải được khung {TF_NAME[tf].toLowerCase()}: {state.message}</p>;
  } else {
    const d = state.data;
    const dir = modelOf(d).direction;
    body = (
      <dl className="m-0 flex flex-col">
        <div className="flex items-baseline justify-between gap-3 border-b border-line pb-2">
          <dt className="text-xs text-muted">Hướng</dt>
          <dd className={cx("m-0 text-sm font-semibold", dir === "up" ? "text-pos" : dir === "down" ? "text-neg" : dir === "unclear" ? "text-fg-2" : "text-event")}>{DIRECTION_LABEL[dir]}</dd>
        </div>
        {ROWS.map((r) => (
          <div key={r.label} className="grid grid-cols-[120px_minmax(0,1fr)] items-start gap-3 border-b border-line py-2 last:border-b-0">
            <dt className="pt-px text-xs text-muted">{r.label}</dt>
            <dd className="m-0 min-w-0"><Cell m={r.get(d)} /></dd>
          </div>
        ))}
        <p className="m-0 pt-2 text-[11px] text-faint">Dữ liệu đến {fmtDate(d.as_of)}</p>
      </dl>
    );
  }
  return (
    <section aria-labelledby={`mtf-${tf}`} className={cx("flex min-w-0 flex-col gap-3 rounded-xl border bg-surface p-4", current ? "border-pos/40" : "border-line")}>
      <header className="flex items-center justify-between gap-2">
        <div className="flex flex-col">
          <h3 id={`mtf-${tf}`} className="m-0 text-base font-semibold">{TF_NAME[tf]}</h3>
          <span className="text-xs text-muted">{TF_ROLE[tf]}</span>
        </div>
        {current ? (
          <span className="rounded-full border border-pos/40 px-2.5 py-0.5 text-[11px] font-medium text-pos">Đang xem</span>
        ) : (
          <Link href={symbolHref(symbol, tf)} className="inline-flex min-h-8 items-center rounded-full border border-line-strong px-2.5 text-[11px] font-medium text-fg-2 hover:border-muted hover:text-fg">Mở khung này</Link>
        )}
      </header>
      {body}
    </section>
  );
}

/** Tín hiệu đang chờ ở từng khung: sự kiện mới nhất chưa xác nhận, hoặc điều kiện đầu tiên còn chờ. */
function pendingText(frames: [string, Analysis][]): string {
  const out: string[] = [];
  for (const [name, d] of frames) {
    const m = modelOf(d);
    if (m.latest && m.latest.state !== "confirmed") out.push(`${name}: ${m.latest.kind} ${fmtDate(m.latest.e.date)} chưa xác nhận`);
    else if (m.watch[0]) out.push(`${name}: ${m.watch[0].text}`);
  }
  return out.length ? out.join("; ") : "Không có tín hiệu đang chờ";
}

export function MultiTimeframe({ data }: { data: Analysis }) {
  const other: Timeframe = data.timeframe === "1W" ? "1D" : "1W";
  const [state, setState] = useState<Load>({ status: "loading" });
  useEffect(() => {
    const ac = new AbortController();
    getAnalysis(data.symbol, other, { signal: ac.signal })
      .then((a) => setState({ status: "ok", data: a }))
      .catch((err: unknown) => {
        if (ac.signal.aborted) return;
        setState({ status: "error", message: err instanceof ApiError ? err.message : "lỗi mạng" });
      });
    return () => ac.abort();
  }, [data.symbol, other]);

  const states: Record<Timeframe, Load> = { [data.timeframe]: { status: "ok", data }, [other]: state } as Record<Timeframe, Load>;
  const weekly = states["1W"];
  const daily = states["1D"];
  const both = weekly.status === "ok" && daily.status === "ok" ? [modelOf(weekly.data).direction, modelOf(daily.data).direction] as const : null;
  const unclear = both ? both.includes("unclear") : false;
  const agree = both ? !unclear && both[0] === both[1] : null;
  // Đồng thuận tô theo hướng chung (tăng xanh, giảm đỏ, đi ngang vàng); lệch khung là vàng
  const tone = !both ? null : !agree ? "event" : both[0] === "up" ? "pos" : both[0] === "down" ? "neg" : "event";

  return (
    <div className="flex flex-col gap-4">
      <div className={cx("flex flex-col gap-1 rounded-xl border p-4", tone == null ? "border-line bg-surface" : tone === "pos" ? "border-pos/40 bg-pos-soft" : tone === "neg" ? "border-neg/40 bg-neg-soft" : "border-event/50 bg-event-soft")}>
        <span className="text-xs font-semibold tracking-[0.08em] text-muted uppercase">Mức đồng thuận</span>
        {both && weekly.status === "ok" && daily.status === "ok" ? (
          <>
            <span className={cx("text-base font-semibold", tone === "pos" ? "text-pos" : tone === "neg" ? "text-neg" : "text-event")}>
              {agree
                ? `Đồng thuận 2/2 khung có dữ liệu: cùng ${DIRECTION_LABEL[both[0]].toLowerCase()}`
                : unclear
                  ? `Chưa đồng thuận: khung ${both[0] === "unclear" ? "tuần" : "ngày"} chưa có xu hướng rõ`
                  : "Lệch khung: khung tuần và khung ngày khác hướng"}
            </span>
            <dl className="m-0 mt-1 grid grid-cols-1 gap-x-6 gap-y-1.5 text-[13px] sm:grid-cols-2">
              <div className="flex gap-2"><dt className="w-28 flex-none text-muted">Khung đồng thuận</dt><dd className="m-0 text-fg-2">{agree ? "Tuần, ngày" : "Không có"}</dd></div>
              <div className="flex gap-2"><dt className="w-28 flex-none text-muted">Khung lệch</dt><dd className="m-0 text-fg-2">{agree ? "Không có" : `Tuần ${DIRECTION_LABEL[both[0]].toLowerCase()}, ngày ${DIRECTION_LABEL[both[1]].toLowerCase()}`}</dd></div>
              <div className="flex gap-2"><dt className="w-28 flex-none text-muted">Khung chi phối</dt><dd className="m-0 text-fg-2">Tuần: khung lớn quyết định bối cảnh, khung ngày là nhịp bên trong cấu trúc tuần</dd></div>
              <div className="flex gap-2"><dt className="w-28 flex-none text-muted">Chờ xác nhận</dt><dd className="m-0 text-fg-2">{pendingText([["Tuần", weekly.data], ["Ngày", daily.data]])}</dd></div>
            </dl>
            <span className="text-xs text-muted">Khung 4 giờ chưa có dữ liệu nên không tính vào mức đồng thuận.</span>
          </>
        ) : (
          <span className="text-[13px] text-muted">{state.status === "error" ? "Không so được vì thiếu một khung." : "Đang tải khung còn lại…"}</span>
        )}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Column tf="1W" state={weekly} current={data.timeframe === "1W"} symbol={data.symbol} />
        <Column tf="1D" state={daily} current={data.timeframe === "1D"} symbol={data.symbol} />
        <section aria-labelledby="mtf-4h" className="flex min-w-0 flex-col gap-3 rounded-xl border border-dashed border-line-strong p-4">
          <header className="flex flex-col">
            <h3 id="mtf-4h" className="m-0 text-base font-semibold text-fg-2">4 giờ</h3>
            <span className="text-xs text-muted">Khung nhỏ</span>
          </header>
          <p className="m-0 text-[13px] text-muted">Chưa hỗ trợ: máy chủ chỉ phân tích khung ngày và tuần. Khi có dữ liệu nến 4 giờ, cột này dùng cùng bố cục với hai khung bên cạnh.</p>
        </section>
      </div>
      <p className="m-0 text-xs text-faint">Hướng đọc từ nhãn giai đoạn của engine ở từng khung (Markup: tăng, Markdown: giảm, trong range: đi ngang); không phải tín hiệu mua bán.</p>
    </div>
  );
}
