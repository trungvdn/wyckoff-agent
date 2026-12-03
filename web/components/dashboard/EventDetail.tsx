"use client";

// Bảng Chi tiết sự kiện, thay cột tóm tắt cạnh biểu đồ khi người dùng bấm marker trên biểu đồ, một dòng ở Dòng thời gian
// hay cột Sự kiện. Gồm: thời gian, giá, khối lượng, biên độ, hành vi giá của nến, lý do engine ghi nhận (đánh giá lại),
// bằng chứng đã có / còn chờ, diễn biến trước và sau, sự kiện liên quan. Mọi số lấy từ `Analysis` (nến, sự kiện, đánh giá
// lại); nhóm "khối lượng cao / thấp", "đóng cửa gần đỉnh / đáy" là ngưỡng hiển thị, không phải ngưỡng nhận diện của engine.
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import type { ReactNode } from "react";
import { LessonLink } from "@/components/course/LessonLink";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtPct, fmtPrice, fmtRatio, fmtVolume } from "@/lib/format";
import type { Analysis, WyckoffEvent } from "@/lib/types";
import { useChartFocus } from "./ChartFocus";
import { StateMark } from "./EventState";
import { glossaryOf, modelOf, STATE_HELP, STATE_LABEL } from "./insight";
import { baseKind, distancePct, KindBadge, StatusMark } from "./wyckoffUi";

const AROUND = [-10, -5, 0, 5, 10] as const;

function volumeWord(r: number | null): string | null {
  if (r == null) return null;
  if (r >= 2) return "khối lượng đột biến";
  if (r >= 1.2) return "khối lượng cao";
  if (r <= 0.7) return "khối lượng thấp";
  return "khối lượng trung bình";
}

function closeWord(p: number | null): string | null {
  if (p == null) return null;
  if (p >= 0.7) return "đóng cửa gần đỉnh nến";
  if (p <= 0.3) return "đóng cửa gần đáy nến";
  return "đóng cửa giữa nến";
}

function spreadWord(s: number | null): string | null {
  if (s == null) return null;
  if (s >= 1.5) return "biên độ rộng";
  if (s <= 0.7) return "biên độ hẹp";
  return "biên độ trung bình";
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 border-t border-line px-4 py-3.5">
      <h4 className="m-0 text-[11px] font-semibold tracking-[0.08em] text-muted uppercase">{title}</h4>
      {children}
    </section>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="m-0 font-mono text-sm font-semibold text-fg tabular-nums">{children}</dd>
    </div>
  );
}

export function EventDetail({ d, e }: { d: Analysis; e: WyckoffEvent }) {
  const focus = useChartFocus();
  const i = d.bars.findIndex((b) => b.t === e.date);
  const bar = i >= 0 ? d.bars[i] : null;
  const model = modelOf(d);
  const me = model.byId.get(e.id) ?? null;
  const events = model.events.map((x) => x.e);
  const at = events.findIndex((x) => x.id === e.id);
  const prev = at > 0 ? events[at - 1] : null;
  const next = at >= 0 && at < events.length - 1 ? events[at + 1] : null;
  const def = glossaryOf(e.kind);
  const revisions = me?.history ?? [];
  const valid = me?.valid ?? e.status !== "rejected";
  const s = d.stage;
  const supporting = (s.view === "range" ? (s.primary === "distribution" ? s.distribution : s.accumulation)?.supporting : s.trend_supporting) ?? [];
  const usedAsEvidence = valid && supporting.some((x) => baseKind(x) === baseKind(e.kind));
  const linked = model.conditions.filter((c) => c.label.includes(baseKind(e.kind)) || c.detail.includes(baseKind(e.kind)));
  const behavior = [volumeWord(e.vol_ratio), spreadWord(e.spread_atr), closeWord(e.close_pos)].filter(Boolean).join(", ");
  const open = (x: WyckoffEvent) => focus?.openDetail({ id: x.id, kind: x.kind, date: x.date });

  const confirmed: string[] = [];
  const pending: string[] = [];
  const historical: string[] = [];
  if (me?.state === "confirmed") confirmed.push(me.stateDate && me.stateDate !== e.date ? `Dữ liệu về sau xác nhận ngày ${fmtDate(me.stateDate)}` : "Engine xác nhận ngay tại phiên sự kiện");
  if (me?.state === "detected") pending.push("Chưa đủ dữ liệu về sau để đánh giá lại");
  if (me?.state === "developing") pending.push(`Đang hình thành${me.stateReason ? `: ${me.stateReason}` : ""}`);
  if (usedAsEvidence) confirmed.push("Được dùng làm bằng chứng cho giả thuyết hiện tại");
  for (const c of linked) {
    const t = `${c.label}${c.detail ? ` · ${c.detail}` : ""}`;
    if (!valid || c.historical) historical.push(t);
    else (c.met ? confirmed : pending).push(t);
  }

  return (
    <aside aria-labelledby="evd-h" className="flex min-w-0 flex-col self-start rounded-xl border border-line bg-surface wide:max-h-[calc(100vh-2rem)]">
      <header className="flex flex-none items-start gap-3 border-b border-line px-4 py-3">
        <span className="mt-0.5 flex-none">
          <LessonLink group="events" label={e.kind} className="rounded-md decoration-transparent hover:brightness-125">
            <KindBadge kind={e.kind} />
          </LessonLink>
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h3 id="evd-h" className={cx("m-0 text-[15px] leading-snug font-semibold", !valid && "line-through decoration-neg/60")}>{e.text}</h3>
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            <span className="font-mono tabular-nums">{fmtDate(e.date)}</span>
            {me ? <StateMark state={me.state} /> : <StatusMark status={e.status} />}
          </span>
        </div>
        <button type="button" onClick={() => focus?.closeDetail()} aria-label="Đóng chi tiết sự kiện" className="-mr-1.5 grid size-9 flex-none cursor-pointer place-items-center rounded-md text-muted hover:bg-raised hover:text-fg">
          <X aria-hidden="true" className="size-4" strokeWidth={2} />
        </button>
      </header>

      <div className="flex min-h-0 flex-col overflow-y-auto">
        {me && !me.valid && (
          <p className="m-0 border-b border-neg/30 bg-neg-soft px-4 py-2.5 text-[13px] leading-snug text-fg-2">
            <span className="font-semibold text-neg">{STATE_LABEL[me.state]}{me.stateDate ? ` ngày ${fmtDate(me.stateDate)}` : ""}. </span>
            {me.stateReason ? `${me.stateReason}. ` : ""}{STATE_HELP[me.state]}
          </p>
        )}
        <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-3 px-4 py-3.5">
          <Fact label="Giá đóng cửa">{fmtPrice(e.close)}</Fact>
          <Fact label="Khối lượng">{bar ? fmtVolume(bar.v) : "—"}<span className="block text-xs font-normal text-muted">{fmtRatio(e.vol_ratio)}× TB20</span></Fact>
          <Fact label="Biên độ (spread)">{fmtRatio(e.spread_atr)}× ATR{bar && <span className="block text-xs font-normal text-muted">{fmtPrice(bar.l)}–{fmtPrice(bar.h)}</span>}</Fact>
          <Fact label="Vị trí đóng cửa">{fmtRatio(e.close_pos)}<span className="block text-xs font-normal text-muted">0 đáy · 1 đỉnh</span></Fact>
          {e.confirmed_date && e.confirmed_date !== e.date && <Fact label="Ngày ghi nhận">{fmtDate(e.confirmed_date)}</Fact>}
          <Fact label="Trạng thái"><span className="font-sans">{me ? STATE_LABEL[me.state] : "—"}</span>{me?.stateDate && <span className="block text-xs font-normal text-muted">từ {fmtDate(me.stateDate)}</span>}</Fact>
        </dl>

        <Block title="Hành vi giá">
          <p className="m-0 text-[13px] leading-relaxed text-fg-2">
            {bar && <>Nến mở {fmtPrice(bar.o)}, cao {fmtPrice(bar.h)}, thấp {fmtPrice(bar.l)}, đóng {fmtPrice(bar.c)}. </>}
            {behavior ? `${behavior[0].toUpperCase()}${behavior.slice(1)}.` : null}
          </p>
          {def && (
            <p className="m-0 text-[13px] leading-relaxed text-muted">
              {def}
            </p>
          )}
        </Block>

        <Block title="Lịch sử trạng thái">
          {revisions.length > 0 ? (
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[13px] text-fg-2">
              {revisions.map((c) => (
                <li key={`${c.date}-${c.status}`} className="flex flex-col gap-0.5">
                  <span className="flex items-center justify-between gap-2"><span className="font-mono text-xs text-muted tabular-nums">{fmtDate(c.date)}</span><StatusMark status={c.status} /></span>
                  <span>{c.reason || c.subject}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="m-0 text-[13px] text-fg-2">Nhận diện theo định nghĩa {baseKind(e.kind)} của engine ({e.text.toLowerCase()}); chưa có lần đánh giá lại nào cho sự kiện này.</p>
          )}
        </Block>

        {(confirmed.length > 0 || pending.length > 0 || historical.length > 0) && (
          <Block title="Bằng chứng">
            <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[13px] leading-snug">
              {confirmed.map((t) => <li key={t} className="flex gap-2 text-fg"><span aria-hidden="true" className="w-3 flex-none text-pos">✓</span><span className="min-w-0">{t}<span className="sr-only"> (đã có)</span></span></li>)}
              {pending.map((t) => <li key={t} className="flex gap-2 text-fg-2"><span aria-hidden="true" className="w-3 flex-none text-muted">○</span><span className="min-w-0">{t}<span className="sr-only"> (chưa có)</span></span></li>)}
              {historical.map((t) => <li key={t} className="flex gap-2 text-muted"><span aria-hidden="true" className="w-3 flex-none">↺</span><span className="min-w-0">{t} <span className="text-xs">(bằng chứng lịch sử)</span></span></li>)}
            </ul>
          </Block>
        )}

        {i >= 0 && (
          <Block title="Diễn biến trước và sau">
            <table className="w-full border-collapse text-[13px]">
              <caption className="sr-only">Giá đóng cửa quanh phiên sự kiện, so với giá đóng cửa phiên sự kiện</caption>
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th scope="col" className="py-1 font-normal">Phiên</th>
                  <th scope="col" className="py-1 text-right font-normal">Đóng cửa</th>
                  <th scope="col" className="py-1 text-right font-normal">So với sự kiện</th>
                </tr>
              </thead>
              <tbody>
                {AROUND.map((k) => {
                  const b = d.bars[i + k];
                  if (!b) return null;
                  const pct = k === 0 ? null : distancePct(b.c, e.close);
                  return (
                    <tr key={k} className={cx("border-t border-line", k === 0 && "font-semibold text-fg")}>
                      <th scope="row" className="py-1.5 text-left font-mono text-xs font-normal text-fg-2 tabular-nums">{k === 0 ? "Sự kiện" : `${k > 0 ? "+" : ""}${k}`} · {fmtDate(b.t)}</th>
                      <td className="py-1.5 text-right font-mono tabular-nums">{fmtPrice(b.c)}</td>
                      <td className={cx("py-1.5 text-right font-mono tabular-nums", pct == null ? "text-muted" : pct > 0 ? "text-pos" : pct < 0 ? "text-neg" : "text-ref")}>{pct == null ? "—" : fmtPct(pct)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="m-0 text-[11px] text-faint">Mô tả diễn biến đã xảy ra, không phải tín hiệu hay dự báo.</p>
          </Block>
        )}

        {(prev || next) && (
          <Block title="Sự kiện liên quan">
            <div className="grid grid-cols-2 gap-2">
              {[prev, next].map((x, k) => x ? (
                <button key={x.id} type="button" onClick={() => open(x)} className={cx("flex min-w-0 cursor-pointer flex-col gap-1 rounded-lg border border-line p-2.5 text-left hover:border-line-strong hover:bg-raised", k === 1 && "items-end text-right")}>
                  <span className="flex items-center gap-1 text-[11px] text-muted">
                    {k === 0 && <ArrowLeft aria-hidden="true" className="size-3" />}{k === 0 ? "Trước đó" : "Tiếp theo"}{k === 1 && <ArrowRight aria-hidden="true" className="size-3" />}
                  </span>
                  <KindBadge kind={x.kind} />
                  <span className="font-mono text-[11px] text-fg-2 tabular-nums">{fmtDate(x.date)}</span>
                </button>
              ) : <span key={k} />)}
            </div>
          </Block>
        )}
      </div>
    </aside>
  );
}
