"use client";

// Cột Chẩn đoán bên phải biểu đồ (Wyckoff Workspace, 10/12/2026): Tiến trình chu kỳ A–E kèm "Composite Man đang làm gì?",
// 3 Quy luật Wyckoff, Mức giá & mục tiêu P&F, Bước tiếp theo. Nội dung chẩn đoán do engine dựng (`data.diagnosis`,
// wyckoff/web/diagnosis.py), mức giá từ `levels` / `target` qua `modelOf`. Chỉ mô tả trạng thái: không có vùng mua, cắt lỗ
// hay tỷ lệ R:R (bất biến 6). Bấm một sự kiện thì cột này thành Chi tiết sự kiện, như Wyckoff Snapshot trước đây.
import { Check, CircleUser, Minus, X } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { UnderlineTabs } from "@/components/ui/UnderlineTabs";
import { useHeaderQuote } from "@/components/layout/QuoteContext";
import { fmtDate, fmtPrice } from "@/lib/format";
import { TIMEFRAMES } from "@/lib/market";
import type { Analysis, LawTone, Target } from "@/lib/types";
import { CollapseButton, useChartFocus } from "./ChartFocus";
import { EventDetail } from "./EventDetail";
import { modelOf } from "./insight";
import { useLearnMode } from "./LearnMode";

const STEP_NAMES = {
  accumulation: ["Dừng giảm", "Xây nguyên nhân", "Spring / Test", "SOS / LPS", "Markup"],
  distribution: ["Dừng tăng", "Xây nguyên nhân", "UTAD", "SOW / LPSY", "Markdown"],
  redistribution: ["Dừng giảm", "Xây nguyên nhân", "UTAD", "SOW / LPSY", "Markdown"],
  unclear: ["Dừng đà cũ", "Xây nguyên nhân", "Kiểm tra biên", "SOS / SOW", "Thoát range"],
} as const;

const PHASE_HELP: Record<string, string> = {
  A: "Pha A: đà cũ dừng lại (PS, SC, AR, ST hoặc PSY, BC, AR, ST); trading range hình thành.",
  B: "Pha B: giá đi ngang trong range để xây nguyên nhân, cung cầu giằng co.",
  C: "Pha C: phép thử cuối (Spring ở tích lũy, UTAD ở phân phối) trước khi giá rời range.",
  D: "Pha D: phía thắng thế lộ rõ (SOS, LPS hoặc SOW, LPSY), giá nghiêng về một biên của range.",
  E: "Pha E: giá đã rời range và đi trong xu hướng (Markup hoặc Markdown).",
};

const LAW_HELP: Record<string, string> = {
  supply_demand: "Cầu lớn hơn cung thì giá tăng, ngược lại thì giảm. Engine so khối lượng trung bình của phiên tăng với phiên giảm.",
  cause_effect: "Range càng dài (nguyên nhân) thì nhịp đi sau khi rời range (kết quả) càng lớn; mục tiêu P&F đo từ độ dài range.",
  effort_result: "Khối lượng (nỗ lực) phải đi cùng biên độ giá (kết quả). Khối lượng lớn mà giá đi ít là dấu hiệu hấp thụ.",
};

const TONE: Record<LawTone, { box: string; text: string; icon: ReactNode }> = {
  ok: { box: "bg-pos-soft text-pos", text: "text-pos", icon: <Check className="size-3.5" strokeWidth={3} aria-hidden="true" /> },
  warn: { box: "bg-event-soft text-event", text: "text-event", icon: <Minus className="size-3.5" strokeWidth={3} aria-hidden="true" /> },
  bad: { box: "bg-neg-soft text-neg", text: "text-neg", icon: <X className="size-3.5" strokeWidth={3} aria-hidden="true" /> },
};
const TONE_LABEL: Record<LawTone, string> = { ok: "nghiêng về cầu", warn: "trung tính", bad: "nghiêng về cung" };

/** Nội dung một tab, nằm thẳng trong thẻ của cột (không lồng thẻ). Tên tab đã nói tiêu đề nên tiêu đề chỉ cho trình đọc
 *  màn hình, trừ khi có `aside` (nhãn giai đoạn) thì hiện cùng hàng. `fill`: ở màn rộng cao hết phần còn lại của cột. */
function Panel({ id, title, aside, fill = false, children }: { id: string; title: string; aside?: ReactNode; fill?: boolean; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className={cx("flex flex-col gap-3", fill && "wide:flex-1")}>
      {aside ? (
        <div className="flex items-center justify-between gap-2">
          <h2 id={id} className="m-0 text-xs font-medium text-muted">{title}</h2>
          {aside}
        </div>
      ) : (
        <h2 id={id} className="sr-only">{title}</h2>
      )}
      {children}
    </section>
  );
}

function Progress({ d, learn, onLaws }: { d: Analysis; learn: boolean; onLaws: () => void }) {
  const diag = d.diagnosis;
  const dist = diag.side === "distribution";
  // Trong range mà hai giả thuyết còn ngang nhau: không gọi tên bên nào, không tô màu tăng / giảm
  const unclear = d.stage.view === "range" && d.stage.title.includes("chưa phân định");
  const names = STEP_NAMES[unclear ? "unclear" : !dist ? "accumulation" : d.stage.title.startsWith("Re-distribution") ? "redistribution" : "distribution"];
  const tone = unclear
    ? { text: "text-fg-2", bar: "bg-line-strong", done: "bg-raised text-fg-2", ring: "border-line-strong text-fg" }
    : dist
      ? { text: "text-stage-dist", bar: "bg-stage-dist", done: "bg-stage-dist text-bg", ring: "border-stage-dist text-stage-dist" }
      : { text: "text-pos", bar: "bg-pos", done: "bg-pos text-on-pos", ring: "border-pos text-pos" };
  const cur = diag.phase ? "ABCDE".indexOf(diag.phase) : -1;
  return (
    <Panel
      id="diag-progress-h"
      title="Giai đoạn"
      fill
      aside={<span className={cx("rounded px-1.5 py-0.5 text-[11px] font-semibold", unclear ? "bg-raised text-fg-2" : dist ? "bg-raised text-stage-dist" : "bg-pos-soft text-pos")}>{d.stage.title}</span>}
    >
      <ol aria-label={`Pha hiện tại: ${cur >= 0 ? diag.phase : d.phase.title}`} className="m-0 flex list-none items-start p-0">
        {names.map((name, i) => {
          const state = i < cur ? "done" : i === cur ? "current" : "pending";
          return (
            <li key={name} aria-current={state === "current" ? "step" : undefined} className="relative flex flex-1 flex-col items-center gap-1.5">
              {i > 0 && (
                <span aria-hidden="true" className={cx("absolute top-[11px] right-1/2 h-0.5 w-full", i <= cur ? tone.bar : "bg-line")} />
              )}
              <span
                className={cx(
                  "relative z-[1] grid size-6 place-items-center rounded-full text-[11px] font-bold",
                  state === "done" && tone.done,
                  state === "current" && `border-2 bg-bg ${tone.ring}`,
                  state === "pending" && "bg-raised text-faint",
                )}
              >
                {"ABCDE"[i]}
              </span>
              <span className={cx("text-center text-[10px] leading-tight", state === "current" ? cx("font-semibold", tone.text) : state === "done" ? "text-fg-2" : "text-faint")}>
                {name}
              </span>
            </li>
          );
        })}
      </ol>
      {/* Một ô giữ chỗ cho dòng chú thích pha, để đổi mã thì thẻ bên dưới không nhảy */}
      <p className={cx("m-0 flex-none text-xs leading-5", learn ? "min-h-10" : "min-h-5", cur < 0 ? "font-medium text-fg-2" : "text-muted")}>
        {cur < 0 ? d.phase.phase === "potential" && d.phase.title : learn && diag.phase ? PHASE_HELP[diag.phase] : null}
      </p>
      {/* Cao hết phần còn lại của cột: đáy thẻ luôn sát chân Bước tiếp theo, không để mảng trống giữa hai phần */}
      <div className="flex min-h-[148px] flex-col rounded-lg border border-line bg-sunken px-3 py-2.5 wide:flex-1">
        <div className={cx("mb-1 flex items-center gap-1.5 text-[11px] font-semibold", tone.text)}>
          <CircleUser aria-hidden="true" className="size-3.5" strokeWidth={2} />
          Composite Man đang làm gì?
        </div>
        <p className="m-0 text-[13px] leading-relaxed text-fg-2 tabular-nums">{diag.composite_man}</p>
        {/* Màn hình cao (từ 960px) còn chỗ: tóm tắt 3 quy luật, bấm để mở tab có diễn giải */}
        <button
          type="button"
          onClick={onLaws}
          aria-label="Mở tab 3 Quy luật Wyckoff"
          className="mt-3 hidden w-full cursor-pointer flex-col gap-2 border-t border-line pt-3 text-left transition-colors hover:text-fg wide:[@media(min-height:960px)]:flex"
        >
          <span className="text-[11px] font-semibold text-muted">3 quy luật Wyckoff</span>
          {diag.laws.map((l) => (
            <span key={l.key} className="flex items-baseline justify-between gap-3 text-xs">
              <span className="flex-none text-fg-2">{l.name}</span>
              <span className={cx("text-right font-medium", TONE[l.tone].text)}>{l.verdict}</span>
            </span>
          ))}
        </button>
        <span aria-hidden="true" className="h-2 flex-none" />
        {learn && (
          <p className="m-0 mt-auto border-t border-line pt-2 text-[11px] leading-relaxed text-muted">
            Composite Man là hình mẫu &ldquo;tay to&rdquo; Wyckoff dùng để đọc thị trường: một nhà đầu tư lớn gom hàng ở vùng thấp, phân phối ở vùng cao.
          </p>
        )}
      </div>
    </Panel>
  );
}

function Laws({ d, learn }: { d: Analysis; learn: boolean }) {
  return (
    <Panel id="diag-laws-h" title="3 Quy luật Wyckoff">
      <ul className="m-0 flex list-none flex-col divide-y divide-line p-0 [&>li]:py-2.5 [&>li:first-child]:pt-0 [&>li:last-child]:pb-0">
        {d.diagnosis.laws.map((l) => {
          const t = TONE[l.tone];
          return (
            <li key={l.key} className="flex gap-2.5">
              <span title={TONE_LABEL[l.tone]} className={cx("grid size-[22px] flex-none place-items-center rounded-md", t.box)}>
                {t.icon}
                <span className="sr-only">{TONE_LABEL[l.tone]}</span>
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                  <span className="text-xs font-semibold text-fg">{l.name}</span>
                  <span className={cx("text-[11px] font-semibold", t.text)}>{l.verdict}</span>
                </div>
                <p className="m-0 text-[11px] leading-relaxed text-muted tabular-nums">{l.detail}</p>
                {learn && <p className="m-0 text-[11px] leading-relaxed text-faint">{LAW_HELP[l.key]}</p>}
              </div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

function Tile({ label, value, sub, tone = "text-fg" }: { label: string; value: string; sub: string; tone?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-lg bg-sunken px-2.5 py-2">
      <span className="text-[10px] font-semibold tracking-[0.04em] text-muted uppercase">{label}</span>
      <span className={cx("font-mono text-base font-semibold tabular-nums", tone)}>{value}</span>
      <span title={sub} className="line-clamp-2 text-[10px] leading-snug text-faint">{sub}</span>
    </div>
  );
}

function targetSub(t: Target | null, kind: "conservative" | "aggressive"): string {
  if (!t) return "Engine chưa đo được mục tiêu";
  if (t.reached && kind === "conservative") return "Giá đã đi qua mức này";
  return `Đếm P&F ${t.columns} cột${t.provisional ? " · tạm tính" : ""}`;
}

function Levels({ d }: { d: Analysis }) {
  const m = modelOf(d);
  const dist = d.diagnosis.side === "distribution";
  const t = dist ? d.target_down : d.target;
  const inv = m.invalidation;
  return (
    <Panel id="diag-levels-h" title="Mức giá & mục tiêu">
      <div className="grid grid-cols-2 gap-2">
        <Tile
          label="Mức xác nhận"
          value={fmtPrice(m.confirm?.price)}
          sub={m.confirm?.label ?? "Engine chưa đặt mức xác nhận"}
          tone={m.confirm ? "text-pos" : "text-faint"}
        />
        <Tile
          label={inv?.triggered ? "Đã vô hiệu" : "Mức vô hiệu"}
          value={fmtPrice(inv?.level.price)}
          sub={inv?.level.label ?? "Engine chưa đặt mức vô hiệu"}
          tone={inv ? "text-neg" : "text-faint"}
        />
        <Tile label={dist ? "Mục tiêu giảm (thận trọng)" : "Mục tiêu P&F (thận trọng)"} value={fmtPrice(t?.conservative)} sub={targetSub(t, "conservative")} tone={t ? "text-fg" : "text-faint"} />
        <Tile label={dist ? "Mục tiêu giảm (tham vọng)" : "Mục tiêu P&F (tham vọng)"} value={fmtPrice(t?.aggressive)} sub={targetSub(t, "aggressive")} tone={t ? "text-fg" : "text-faint"} />
      </div>
    </Panel>
  );
}

/** Chân cột: tập kiểm chứng cách đọc bằng vốn ảo. Chỉ mô tả, không khuyến nghị (bất biến 6). */
function NextStep({ symbol }: { symbol: string }) {
  return (
    <section aria-labelledby="diag-next-h" className="flex flex-col gap-2 border-t border-line px-3 py-2.5">
      <h2 id="diag-next-h" className="sr-only">Bước tiếp theo</h2>
      <p className="m-0 text-[11px] leading-snug text-muted">
        Tự kiểm chứng cách đọc bằng vốn ảo ở Đầu tư giả lập.
      </p>
      <Link
        href={symbol === "DEMO" ? "/dau-tu-gia-lap" : `/dau-tu-gia-lap?ma=${encodeURIComponent(symbol)}`}
        title={symbol === "DEMO" ? "Mở Đầu tư giả lập (vốn ảo)" : `Đặt lệnh ${symbol} ở Đầu tư giả lập (vốn ảo)`}
        className="inline-flex h-10 items-center justify-center rounded-lg bg-pos px-4 text-[13px] font-semibold text-on-pos transition-colors hover:bg-pos-hover wide:h-9"
      >
        Tập đặt lệnh với vốn ảo
      </Link>
      <p className="m-0 text-center text-[10px] text-faint">Mô tả trạng thái theo Wyckoff · không phải khuyến nghị đầu tư</p>
    </section>
  );
}

type DiagTab = "progress" | "laws" | "levels";
const TABS: { key: DiagTab; label: string; full: string }[] = [
  { key: "progress", label: "Tiến trình", full: "Tiến trình chu kỳ" },
  { key: "laws", label: "3 Quy luật", full: "3 Quy luật Wyckoff" },
  { key: "levels", label: "Mức giá", full: "Mức giá và mục tiêu" },
];

export function DiagnosisPanel({ data }: { data: Analysis }) {
  const focus = useChartFocus();
  const { on: learn } = useLearnMode();
  const [tab, setTab] = useState<DiagTab>("progress");
  const quote = useHeaderQuote();
  const detail = focus?.detail ? data.events.find((e) => e.id === focus.detail) : null;
  if (detail) return <EventDetail key={detail.id} d={data} e={detail} />;
  const shown = TABS.find((t) => t.key === tab) ?? TABS[0];
  // Một thẻ (21/12/2026): hàng tab và nút thu gọn cột, nội dung tab, chân Bước tiếp theo; màn rộng cao bằng thẻ biểu đồ
  // (chân dính đáy thẻ), phần nội dung cuộn bên trong
  return (
    <div className="flex flex-col rounded-[10px] border border-line bg-surface wide:h-[calc(var(--chart-h,620px)_+_var(--chart-chrome,150px))]">
      <div className="flex-none border-b border-line pl-3">
        <UnderlineTabs
          label="Chẩn đoán Wyckoff"
          className="border-b-0"
          tabsClassName="gap-4"
          trailing={<span className="pr-1"><CollapseButton side="right" label="cột Chẩn đoán" /></span>}
          tabs={TABS.map((t) => ({
            key: t.key, label: t.label, ariaLabel: t.full, active: t.key === shown.key,
            id: `diag-tab-${t.key}`, controls: "diag-tabpanel", onClick: () => setTab(t.key),
          }))}
        />
      </div>
      <div id="diag-tabpanel" role="tabpanel" aria-labelledby={`diag-tab-${shown.key}`} className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-3">
        {/* Thời điểm của chẩn đoán: theo nến đã đóng của khung đang xem; thanh mã đang Trực tiếp thì nói rõ giá đó chưa
            vào phân tích (không tính lại ở trình duyệt) */}
        <p className="m-0 -mb-1 text-[11px] leading-4 text-faint tabular-nums">
          Khung {TIMEFRAMES.find((t) => t.id === data.timeframe)?.label ?? data.timeframe} · nến đã đóng tới {fmtDate(data.as_of)}
          {quote?.symbol === data.symbol && quote.badge.kind === "live" && " · giá trực tiếp ở thanh mã chưa vào phân tích"}
        </p>
        {shown.key === "progress" && <Progress d={data} learn={learn} onLaws={() => setTab("laws")} />}
        {shown.key === "laws" && <Laws d={data} learn={learn} />}
        {shown.key === "levels" && <Levels d={data} />}
      </div>
      {/* Chung cho cả ba tab */}
      <NextStep symbol={data.symbol} />
    </div>
  );
}
