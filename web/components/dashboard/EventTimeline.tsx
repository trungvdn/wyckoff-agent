"use client";

// Event Explorer: sự kiện Wyckoff của cấu trúc hiện tại, mỗi sự kiện hai dòng (loại, tên, ngày, trạng thái chuẩn hóa của
// mô hình thống nhất; giá đóng cửa, khối lượng, biên độ theo ATR) và phần mở / gập có bằng chứng xác nhận và lịch sử đổi
// trạng thái. Lọc theo trạng thái (Phát hiện, Đang hình thành, Xác nhận, Vô hiệu sau ghi nhận, Bác bỏ) và theo loại, sắp
// xếp theo thời gian. Sự kiện bị bác bỏ không bao giờ bị ẩn khỏi lịch sử. Bấm tên sự kiện mở Chi tiết cạnh biểu đồ.
import { ArrowDownUp, ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";
import { LessonLink } from "@/components/course/LessonLink";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtDateShort, fmtInt, fmtPrice, fmtRatio } from "@/lib/format";
import type { Analysis } from "@/lib/types";
import { useChartActive, useChartFocus } from "./ChartFocus";
import { StateMark } from "./EventState";
import { modelOf, STATE_DOT, STATE_LABEL, type EventState, type ModelEvent } from "./insight";
import { baseKind, KindBadge, StatusMark } from "./wyckoffUi";

/** Bối cảnh khối lượng bằng lời từ tỷ lệ so với TB20 (ngưỡng hiển thị, không phải ngưỡng nhận diện của engine). */
function volumeWord(r: number | null): string | null {
  if (r == null) return null;
  if (r >= 2) return "Khối lượng đột biến";
  if (r >= 1.2) return "Khối lượng cao";
  if (r <= 0.7) return "Khối lượng thấp";
  return "Khối lượng trung bình";
}

const CHIP = "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium whitespace-nowrap transition-colors";
const chipTone = (on: boolean) => (on ? "border-line-strong bg-raised text-fg" : "border-line text-muted hover:border-line-strong hover:text-fg-2");

function Stat({ label, children, hint }: { label: string; children: ReactNode; hint: string }) {
  return (
    <span title={hint} className="whitespace-nowrap">
      <span className="text-muted">{label} </span>
      <span className="text-fg-2">{children}</span>
    </span>
  );
}

function Row({ m, open, onToggle }: { m: ModelEvent; open: boolean; onToggle: () => void }) {
  const e = m.e;
  const invalid = !m.valid;
  const focus = useChartFocus();
  const target = { id: e.id, kind: e.kind, date: e.date };
  const active = useChartActive()?.id === e.id;
  const pinned = focus?.pinned?.id === e.id;
  const vol = volumeWord(e.vol_ratio);
  const detailId = `ev-detail-${e.id}`;
  return (
    <li
      className={cx("border-t border-line first:border-t-0 transition-colors", active ? "bg-raised" : "hover:bg-raised/50", invalid && "opacity-70")}
      onMouseEnter={() => focus?.hover(target)}
      onMouseLeave={() => focus?.hover(null)}
    >
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 px-3 py-2">
        <span className="row-span-2 self-start pt-0.5">
          <LessonLink group="events" label={e.kind} className="rounded-md decoration-transparent hover:brightness-125">
            <KindBadge kind={e.kind} />
          </LessonLink>
        </span>
        <button
          type="button"
          aria-pressed={pinned}
          aria-label={`${e.kind}, ${e.text}, ${fmtDate(e.date)}, ${STATE_LABEL[m.state]}. Mở chi tiết và xem trên biểu đồ`}
          onClick={() => focus?.openDetail(target)}
          onFocus={() => focus?.hover(target)}
          onBlur={() => focus?.hover(null)}
          disabled={!focus}
          className="min-w-0 cursor-pointer truncate rounded text-left text-[13px] font-semibold text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos disabled:cursor-default"
        >
          <span className={cx(invalid && "text-fg-2 line-through decoration-neg/60")}>{e.text}</span>
        </button>
        <span className="flex items-center gap-3">
          <span className="font-mono text-xs text-fg-2 tabular-nums">{fmtDate(e.date)}</span>
          <StateMark state={m.state} short className="w-[104px]" />
          <button
            type="button"
            aria-expanded={open}
            aria-controls={detailId}
            aria-label={open ? "Ẩn bằng chứng" : "Xem bằng chứng"}
            onClick={onToggle}
            className="-my-1 grid size-8 cursor-pointer place-items-center rounded-md text-muted hover:bg-raised hover:text-fg"
          >
            <ChevronDown aria-hidden="true" className={cx("size-4 transition-transform", open && "rotate-180")} strokeWidth={2} />
          </button>
        </span>
        <span className="col-start-2 col-end-4 flex flex-wrap gap-x-4 gap-y-0.5 font-mono text-[11px] tabular-nums">
          <Stat label="Đóng cửa" hint="Giá đóng cửa phiên sự kiện">{fmtPrice(e.close)}</Stat>
          <Stat label="KL" hint="Khối lượng so với trung bình 20 phiên">{fmtRatio(e.vol_ratio)}× TB20</Stat>
          <Stat label="Biên độ" hint="Biên độ nến so với ATR">{fmtRatio(e.spread_atr)}× ATR</Stat>
        </span>
      </div>
      {open && (
        <dl id={detailId} className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 border-t border-dashed border-line py-2 pr-3 pl-[4.25rem] text-xs">
          <dt className="text-muted">Vị trí đóng cửa</dt>
          <dd className="m-0 font-mono text-fg-2 tabular-nums">{fmtRatio(e.close_pos)} <span className="font-sans text-muted">(0 là đáy nến, 1 là đỉnh nến)</span></dd>
          {vol && (<><dt className="text-muted">Khối lượng</dt><dd className="m-0 text-fg-2">{vol} so với 20 phiên trước</dd></>)}
          {e.confirmed_date && e.confirmed_date !== e.date && (<><dt className="text-muted">Ghi nhận</dt><dd className="m-0 font-mono text-fg-2 tabular-nums">{fmtDate(e.confirmed_date)} <span className="font-sans text-muted">(engine biết sự kiện từ phiên này)</span></dd></>)}
          <dt className="text-muted">Trạng thái</dt>
          <dd className="m-0 text-fg-2">{STATE_LABEL[m.state]}{m.stateDate ? ` từ ${fmtDate(m.stateDate)}` : ""}{m.stateReason ? `: ${m.stateReason}` : ""}</dd>
          {invalid && (<><dt className="text-muted">Dùng làm bằng chứng</dt><dd className="m-0 text-neg">Không, chỉ còn là bằng chứng lịch sử</dd></>)}
          <dt className="text-muted">Lịch sử</dt>
          <dd className="m-0">
            {m.history.length ? (
              <ol className="m-0 flex list-none flex-col gap-1 p-0">
                <li className="flex flex-wrap gap-x-2 text-fg-2"><span className="font-mono text-muted tabular-nums">{fmtDate(e.confirmed_date ?? e.date)}</span>Engine ghi nhận sự kiện</li>
                {m.history.map((c) => (
                  <li key={`${c.date}-${c.status}-${c.reason}`} className="flex flex-wrap items-center gap-x-2 text-fg-2">
                    <span className="font-mono text-muted tabular-nums">{fmtDate(c.date)}</span><StatusMark status={c.status} />{c.reason && <span className="text-muted">{c.reason}</span>}
                  </li>
                ))}
              </ol>
            ) : <span className="text-muted">Chưa có lần đánh giá lại nào</span>}
          </dd>
        </dl>
      )}
    </li>
  );
}

const STATES: EventState[] = ["confirmed", "developing", "detected", "invalidated", "rejected"];

export function EventTimeline({ data: d }: { data: Analysis }) {
  const focus = useChartFocus();
  const activeId = useChartActive()?.id;
  const [state, setState] = useState<EventState | null>(null);
  const [kind, setKind] = useState<string | null>(null);
  const [newest, setNewest] = useState(true);
  const [open, setOpen] = useState<string[]>([]);
  const all = modelOf(d).events;
  const kinds = new Map<string, number>();
  for (const m of all) kinds.set(m.kind, (kinds.get(m.kind) ?? 0) + 1);
  const stateCount = (s: EventState) => all.filter((m) => m.state === s).length;
  const filtered = all.filter((m) => (state == null || m.state === state) && (kind == null || m.kind === kind));
  const events = newest ? [...filtered].reverse() : filtered;
  // Sự kiện của cấu trúc hiện tại đã có ở danh sách chính: không lặp ở "Cấu trúc trước"
  const earlier = d.chart_events.filter((e) => !e.current && !all.some((m) => m.e.date === e.t && m.kind === baseKind(e.kind)));
  // API có thể trả hai dòng đánh giá lại giống hệt (cùng ngày, chủ thể, trạng thái, lý do): chỉ hiện một
  const revisions = d.revision_changes.filter((c, i, all) => all.findIndex((x) => x.date === c.date && x.subject === c.subject && x.status === c.status && x.reason === c.reason) === i);
  const toggleOpen = (id: string) => setOpen((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]));

  return (
    <div className="grid grid-cols-1 gap-4 wide:grid-cols-[minmax(0,1fr)_300px]">
      <section aria-labelledby="timeline-h" className="flex min-w-0 flex-col rounded-xl border border-line bg-surface">
        <div className="flex flex-col gap-2.5 border-b border-line p-3 sm:px-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 id="timeline-h" className="m-0 text-sm font-semibold">
              Event Explorer · sự kiện của cấu trúc hiện tại <span className="font-mono text-xs font-normal text-muted">{events.length}/{all.length}</span>
            </h3>
            <span className="flex items-center gap-3">
              {open.length > 0 && (
                <button type="button" onClick={() => setOpen([])} className="cursor-pointer text-xs text-muted hover:text-fg">Gập tất cả</button>
              )}
              <button type="button" onClick={() => setNewest(!newest)} className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2 text-xs text-fg-2 hover:bg-raised hover:text-fg">
                <ArrowDownUp aria-hidden="true" className="size-3.5" strokeWidth={2} />
                {newest ? "Mới nhất trước" : "Cũ nhất trước"}
              </button>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <div role="group" aria-label="Lọc theo trạng thái" className="flex flex-wrap gap-1.5">
              <button type="button" aria-pressed={state == null} onClick={() => setState(null)} className={cx(CHIP, chipTone(state == null))}>
                Tất cả<span className="font-mono text-muted tabular-nums">{all.length}</span>
              </button>
              {STATES.filter((s) => stateCount(s) > 0 || s === "confirmed").map((s) => {
                const on = state === s;
                return (
                  <button key={s} type="button" aria-pressed={on} onClick={() => setState(on ? null : s)} className={cx(CHIP, chipTone(on))}>
                    <span aria-hidden="true" className={cx("size-1.5 rounded-full", STATE_DOT[s])} />
                    {STATE_LABEL[s]}
                    <span className="font-mono text-muted tabular-nums">{stateCount(s)}</span>
                  </button>
                );
              })}
            </div>
            {kinds.size > 1 && (
              <>
                <span aria-hidden="true" className="mx-1 h-5 w-px bg-line" />
                <div role="group" aria-label="Lọc theo loại sự kiện" className="flex flex-wrap gap-1.5">
                  <button type="button" aria-pressed={kind == null} onClick={() => setKind(null)} className={cx(CHIP, chipTone(kind == null))}>Mọi loại</button>
                  {[...kinds.entries()].map(([k, n]) => (
                    <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(kind === k ? null : k)} className={cx(CHIP, "font-mono", chipTone(kind === k))}>
                      {k}<span className="text-muted tabular-nums">{n}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
        {events.length > 0 ? (
          <ol className="m-0 flex list-none flex-col p-0">
            {events.map((m) => <Row key={m.e.id} m={m} open={open.includes(m.e.id)} onToggle={() => toggleOpen(m.e.id)} />)}
          </ol>
        ) : (
          <p className="m-0 px-4 py-6 text-center text-[13px] text-muted">
            {all.length ? "Không có sự kiện khớp bộ lọc." : "Chưa có sự kiện nào thuộc cấu trúc hiện tại."}
          </p>
        )}
        <p className="m-0 border-t border-line px-4 py-2 text-[11px] text-faint">Bấm tên sự kiện để mở chi tiết cạnh biểu đồ (tô sáng và cuộn tới phiên đó); bấm loại để mở bài học; bấm mũi tên để xem lịch sử trạng thái. Sự kiện bị bác bỏ vẫn giữ trong lịch sử nhưng không dùng làm bằng chứng hiện tại.</p>
      </section>

      {(revisions.length > 0 || earlier.length > 0) && (
        <aside aria-label="Đánh giá lại và cấu trúc trước" className="flex min-w-0 flex-col self-start rounded-xl border border-line bg-surface">
          {revisions.length > 0 && (
            <section aria-labelledby="revision-h" className="flex flex-col gap-2 p-4">
              <h3 id="revision-h" className="m-0 text-[11px] font-semibold tracking-[0.08em] text-muted uppercase">Đánh giá lại gần đây</h3>
              <ul className="m-0 flex list-none flex-col gap-2 p-0 text-[13px]">
                {revisions.map((c) => (
                  <li key={`${c.date}-${c.subject}-${c.status}`} className="flex flex-col gap-0.5">
                    <span className="flex justify-between gap-2"><span className="text-fg">{c.subject}</span><StatusMark status={c.status} /></span>
                    <span className="text-xs text-muted">{fmtDate(c.date)}{c.reason ? `: ${c.reason}` : ""}</span>
                  </li>
                ))}
              </ul>
              <p className="m-0 text-[11px] text-faint">Nhãn trên biểu đồ được sửa theo dữ liệu về sau; backtest và điểm tin cậy không dùng nhãn sửa lại.</p>
            </section>
          )}
          {earlier.length > 0 && (
            <section aria-labelledby="earlier-h" className="flex flex-col gap-2 border-t border-line p-4 first:border-t-0">
              <h3 id="earlier-h" className="m-0 text-[11px] font-semibold tracking-[0.08em] text-muted uppercase">
                Cấu trúc trước <span className="font-mono font-normal">{fmtInt(earlier.length)}</span>
                <span className="ml-1 font-normal normal-case tracking-normal">· giá tại đáy / đỉnh nến</span>
              </h3>
              <ul className="m-0 -mx-1.5 flex max-h-72 list-none flex-col overflow-y-auto p-0">
                {[...earlier].reverse().map((e) => {
                  const id = `ce-${e.kind}-${e.i}`;
                  const target = { id, kind: e.kind, date: e.t };
                  return (
                    <li key={id}>
                      <button
                        type="button"
                        disabled={!focus}
                        aria-pressed={focus?.pinned?.id === id}
                        onMouseEnter={() => focus?.hover(target)}
                        onMouseLeave={() => focus?.hover(null)}
                        onClick={() => focus?.togglePin(target)}
                        className={cx(
                          "grid min-h-9 w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-2 rounded-md px-1.5 text-left text-[13px] disabled:cursor-default",
                          activeId === id ? "bg-raised" : "hover:bg-raised/60",
                        )}
                      >
                        <KindBadge kind={e.kind} className="justify-self-start truncate" />
                        <span className="font-mono text-xs text-fg-2 tabular-nums">{fmtDateShort(e.t, "full")}</span>
                        <span title="Giá tại điểm đánh dấu trên biểu đồ (đáy hoặc đỉnh nến)" className="font-mono text-xs text-muted tabular-nums">{fmtPrice(e.price)}</span>
                        <StatusMark status={e.status} className="w-[64px] justify-end" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </aside>
      )}
    </div>
  );
}
