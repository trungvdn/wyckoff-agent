"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { UpgradeLink } from "@/components/billing/UpgradeLink";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtDateShort, fmtInt, fmtMonthYear, fmtPct, fmtPct2, fmtPrice, fmtRatio, fmtVolume } from "@/lib/format";
import type { History, Lean, WyckoffReading } from "@/lib/reading";
import { LessonLink, Mark, PRIMARY_BTN, SECONDARY_BTN, Seg, TwoReads } from "./bits";
import { indexName, LEAN_LABEL, LEAN_TONE, ROLES, SELF_CHECK, STEP_TEXT } from "./readingText";

/** Bước Bối cảnh có thêm `index`: chính là chu kỳ trước đó, rồi chỉ số, rồi sức mạnh tương đối */
export type Sub = "main" | "index" | "alt";
export interface PanelState {
  /** chặng đang chọn ở chu kỳ trước đó */
  chapter: number | null;
  step: number; sub: Sub; eventKey: number; bar: number; role: "buying" | "selling"; option: "wait" | "spring" | "lps"; practice: boolean; votes: Partial<Record<number, Lean>>;
}
interface Props { data: WyckoffReading; state: PanelState; set: (patch: Partial<PanelState>) => void; onPlan: () => void }

const tone = (x: number | null) => (x == null || x === 0 ? "text-fg" : x > 0 ? "text-pos" : "text-neg");

export function StepPanel(props: Props) {
  const { data, state, set, onPlan } = props;
  const s = data.steps[state.step];
  const text = STEP_TEXT[s.id];
  const head = (
    <div>
      <h2 className="m-0 text-[19px] leading-snug font-semibold text-balance">{text.question.replace("{ma}", data.symbol)}</h2>
      <p className="mt-1.5 mb-0 text-[13.5px] text-muted">{text.how.replace("{ma}", data.symbol)}</p>
    </div>
  );
  if (data.locked && s.answer == null) {
    return (
      <Frame>
        {head}
        <p className="m-0 text-[13.5px] text-fg-2">Bối cảnh và cấu trúc đọc miễn phí. Bốn bước còn lại gồm sóng cung cầu, đọc từng nến, đặt mình vào vai Composite Man và lập kế hoạch có trong gói trả phí. Mã DEMO mở đủ sáu bước để bạn xem thử.</p>
        <div><UpgradeLink variant="button">Xem các gói</UpgradeLink></div>
      </Frame>
    );
  }
  const waiting = state.practice && state.step < 5 && state.votes[state.step] == null;
  const missing = state.practice ? [0, 1, 2, 3, 4].find((i) => state.votes[i] == null) : undefined;
  if (state.step === 5 && missing != null) {
    return (
      <Frame>
        <div>
          <h2 className="m-0 text-[19px] font-semibold">Còn bước chưa đọc</h2>
          <p className="mt-1.5 mb-0 text-[13.5px] text-muted">Trả lời đủ năm bước để so với hệ thống và mở phần quyết định.</p>
        </div>
        <button type="button" onClick={() => set({ step: missing, sub: "main" })} className={cx(PRIMARY_BTN, "self-start")}>Tới bước {missing + 1}</button>
      </Frame>
    );
  }
  if (waiting) {
    return (
      <Frame>
        {head}
        <div role="group" aria-label="Cách hiểu của bạn" className="grid gap-2">
          {([1, 0, -1] as Lean[]).map((v) => (
            <button key={v} type="button" onClick={() => set({ votes: { ...state.votes, [state.step]: v } })}
              className="min-h-12 cursor-pointer rounded-lg border border-line-strong px-3.5 text-left text-sm font-semibold transition-colors hover:border-attn hover:bg-attn-soft">{LEAN_LABEL[v]}</button>
          ))}
        </div>
        <p className="m-0 text-[13px] text-muted">Không chấm điểm. Mục đích là so cách đọc.</p>
      </Frame>
    );
  }
  const vote = state.votes[state.step];
  const event = s.id === "structure" && state.sub === "main" ? data.structure.events[state.eventKey] : null;
  const lesson = event?.lesson ? { id: event.lesson, label: `Bài học về ${event.kind}` } : { id: s.lesson, label: "Bài học của bước này" };
  return (
    <Frame>
      {head}
      {state.practice && state.step < 5 && vote != null && (
        <p className="m-0 text-[13.5px] text-fg-2">
          <b className="font-semibold text-fg">Bạn: {LEAN_LABEL[vote].toLowerCase()}. Hệ thống: {LEAN_LABEL[s.lean].toLowerCase()}.</b>{" "}
          {vote === s.lean ? "Hai cách đọc trùng nhau." : "Hai cách đọc khác nhau. Tìm bằng chứng bạn đã đặt nặng hơn."}
        </p>
      )}
      <Body {...props} />
      <div className="mt-auto border-t border-line pt-3 text-[13.5px] text-fg-2">
        {state.step < 5 && <b className={cx("font-semibold", LEAN_TONE[s.lean])}>{LEAN_LABEL[s.lean]}. </b>}<span aria-live="polite">{s.conclusion}</span>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <LessonLink id={lesson.id}>{lesson.label}</LessonLink>
          {state.step < 5
            ? <button type="button" onClick={() => set({ step: state.step + 1, sub: "main" })} className={SECONDARY_BTN}>Sang bước {state.step + 2}</button>
            : <button type="button" onClick={onPlan} className={PRIMARY_BTN}>Lập kế hoạch</button>}
        </div>
      </div>
    </Frame>
  );
}

function Frame({ children }: { children: ReactNode }) {
  return <section className="flex flex-col gap-3.5 rounded-[10px] border border-line bg-surface p-4 wide:min-h-[640px] wide:p-5">{children}</section>;
}

function Row({ label, value, cls }: { label: string; value: string; cls?: string }) {
  return <div className="flex justify-between gap-3 border-b border-grid py-2 text-[13px]"><dt className="text-fg-2">{label}</dt><dd className={cx("m-0 font-medium tabular-nums", cls)}>{value}</dd></div>;
}

function Body({ data, state, set }: Props) {
  const id = data.steps[state.step].id;
  if (id === "context") return <Context data={data} state={state} set={set} />;
  if (id === "structure") return <Structure data={data} state={state} set={set} />;
  if (id === "supply" && data.supply) return <Supply data={data} supply={data.supply} />;
  if (id === "effort" && data.sessions) return <Effort data={data} sessions={data.sessions} state={state} set={set} />;
  if (id === "composite" && data.composite) return <Composite composite={data.composite} symbol={data.symbol} state={state} set={set} />;
  if (id === "decision") return <Decision data={data} state={state} set={set} />;
  return null;
}
type Part = Pick<Props, "data" | "state" | "set">;

function Context({ data, state, set }: Part) {
  const c = data.context, name = indexName(c.benchmark), d = c.divergence;
  const sub: Sub = state.sub === "main" && !c.history ? "index" : state.sub;
  return (
    <>
      <Seg label="Nội dung của bước Bối cảnh" value={sub} onChange={(x) => set({ sub: x })}
        options={[...(c.history ? [{ id: "main" as const, label: "Chu kỳ trước" }] : []), { id: "index", label: name }, { id: "alt", label: "Sức mạnh giá" }]} />
      {sub === "main" && c.history && <Chapters history={c.history} active={state.chapter} onPick={(chapter) => set({ chapter })} />}
      {sub !== "main" && (
        <>
      <dl className="m-0">
        {!c.history && c.prior_pct != null && <Row label={`${data.symbol} trong ${fmtInt(c.prior_bars)} nến ${data.range ? "trước nền" : "gần nhất"}`} value={fmtPct(c.prior_pct)} cls={tone(c.prior_pct)} />}
        <Row label={`${name} so với SMA200`} value={fmtPct(c.index_vs_sma_pct)} cls={tone(c.index_vs_sma_pct)} />
        <Row label={`${name}, 60 nến`} value={fmtPct(c.index_60d_pct)} cls={tone(c.index_60d_pct)} />
        <Row label={`${data.symbol} so với ${name}, 60 nến`} value={fmtPct(c.rs_60d_pct)} cls={tone(c.rs_60d_pct)} />
      </dl>
      {!c.history && <p className="m-0 text-[13.5px] text-fg-2">{c.text}</p>}
      {d && <p className="m-0 text-[13.5px] text-fg-2">Điểm cộng cho {data.symbol}: chỉ số tạo đáy thấp hơn ({fmtPrice(d.index_recent_low)} so với {fmtPrice(d.index_prior_low)}), còn {data.symbol} giữ đáy cao hơn ({fmtPrice(d.stock_recent_low)} so với {fmtPrice(d.stock_prior_low)}).</p>}
        </>
      )}
      {sub === "main" && c.history && <p className="m-0 text-[13.5px] text-fg-2">{c.text}</p>}
    </>
  );
}

const SIDE_TONE = { "-1": "text-neg", 0: "text-fg", 1: "text-pos" } as const;

/** Chu kỳ trước đó: câu tóm tắt xu hướng lớn, rồi từng chặng theo thời gian. Số thứ tự khớp với khung trên biểu đồ */
function Chapters({ history, active, onPick }: { history: History; active: number | null; onPick: (k: number | null) => void }) {
  return (
    <>
      <p className="m-0 text-[13.5px] text-fg-2"><b className={cx("font-semibold", SIDE_TONE[history.trend.way])}>{history.trend.name}. </b>{history.trend.text}</p>
      <ol className="m-0 list-none border-t border-grid p-0" aria-label="Các chặng trước đó, từ cũ tới mới">
        {history.rows.map((r, k) => (
          <li key={`${r.kind}-${r.from}`} className="border-b border-grid">
            <button type="button" aria-pressed={k === active} onClick={() => onPick(k === active ? null : k)}
              className={cx("grid w-full cursor-pointer grid-cols-[20px_minmax(0,1fr)_auto] items-baseline gap-x-2 rounded-md px-1 text-left text-[13px] transition-colors focus-visible:-outline-offset-2",
                r.kind === "base" ? "min-h-11 py-1.5" : "min-h-10 py-1 wide:min-h-8", k === active ? "bg-attn-soft" : "hover:bg-sunken")}>
              <span className="text-xs text-muted tabular-nums">{fmtInt(k + 1)}</span>
              <span className="min-w-0">
                <span className={cx(r.kind === "base" && "font-semibold", SIDE_TONE[r.side])}>{r.name}</span>
                {r.pct != null && <span className={cx("ml-1.5 tabular-nums", SIDE_TONE[r.side])}>{fmtPct(r.pct)}</span>}
                {r.live && r.kind === "leg" && <span className="ml-1.5 text-muted">đang diễn ra</span>}
                {r.why && <span className="block text-xs text-muted">{r.why}</span>}
              </span>
              <span className="text-right text-xs whitespace-nowrap text-muted tabular-nums">{fmtMonthYear(r.from)}, {fmtInt(r.n)} nến</span>
            </button>
          </li>
        ))}
      </ol>
      <p className="m-0 text-xs text-muted">Tên từng nền đặt lại theo dữ liệu tới phiên cuối, nên rõ hơn lúc nền đang diễn ra.</p>
    </>
  );
}

function Structure({ data, state, set }: Part) {
  const { events, cause } = data.structure;
  return (
    <>
      {cause && <Seg label="Lớp vẽ trên biểu đồ" value={state.sub} onChange={(sub) => set({ sub })} options={[{ id: "main", label: "Sự kiện" }, { id: "alt", label: "Nguyên nhân" }]} />}
      {state.sub === "alt" && cause ? (
        <>
          <p className="m-0 text-[13.5px] text-fg-2">Luật Nhân quả: nền càng tích được nhiều thì xu hướng sau đó càng có chỗ đi. Phép đếm P&amp;F đo độ rộng nền để ước lượng quãng đường.</p>
          <dl className="m-0">
            <Row label="Độ dài nền" value={`${fmtInt(cause.bars)} nến`} />
            <Row label="Số cột P&F" value={fmtInt(cause.columns)} />
            <Row label={`Vùng giá nếu thoát ${cause.direction === "up" ? "lên" : "xuống"}`} value={cause.conservative == null ? "Chưa tính được" : `${fmtPrice(cause.conservative)}–${fmtPrice(cause.aggressive)}`} />
          </dl>
          <p className="m-0 text-[13.5px] text-fg-2">{cause.provisional !== false && "Con số này còn tạm tính vì nền chưa kết thúc. "}Nó cho biết tiềm năng, không cho biết hướng, và không phải dự báo giá.</p>
          <div><LessonLink id="3-11">Vì sao tích lũy lâu thì tăng mạnh?</LessonLink></div>
        </>
      ) : events.length === 0 ? (
        <p className="m-0 text-[13.5px] text-fg-2">Chưa có sự kiện nào trong vùng đang xem. Khi có một nền mới, các bài kiểm tra như SC, ST, Spring sẽ hiện ở đây.</p>
      ) : (
        <ul className="m-0 list-none p-0">
          {events.map((e, i) => (
            <li key={`${e.kind}-${e.date ?? i}`}>
              <button type="button" aria-expanded={i === state.eventKey} onClick={() => set({ eventKey: i })}
                className={cx("grid w-full cursor-pointer grid-cols-[68px_1fr] gap-2.5 border-b border-grid px-2 py-2 text-left text-[13px] transition-colors", i === state.eventKey ? "bg-attn-soft" : "hover:bg-sunken")}>
                <span><b className={cx("block font-semibold", e.i == null && "text-muted")}>{e.kind}</b><small className="block text-xs text-muted tabular-nums">{e.date ? fmtDateShort(e.date, data.timeframe) : "chưa có"}</small></span>
                <span>
                  {e.question}
                  {e.status === "developing" && <small className="block text-xs text-event">đang chờ xác nhận</small>}
                  {i === state.eventKey && <span className="mt-1 block text-fg-2">{e.answer}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Supply({ data, supply }: { data: WyckoffReading; supply: NonNullable<WyckoffReading["supply"]> }) {
  const waves = supply.waves.slice(-6), day = (i: number) => fmtDateShort(data.bars[i].t);
  return (
    <>
      <table className="w-full border-collapse text-[13px] tabular-nums">
        <thead><tr className="text-xs text-muted [&>th]:border-b [&>th]:border-line [&>th]:py-1.5 [&>th]:font-medium"><th className="text-left">Sóng</th><th className="text-right">Nến</th><th className="text-right">Khối lượng</th><th className="text-right">Giá</th></tr></thead>
        <tbody>
          {waves.map((z) => (
            <tr key={z.a} className="[&>td]:border-b [&>td]:border-grid [&>td]:py-2">
              <td><span className={z.live ? "text-event" : z.pct > 0 ? "text-pos" : "text-neg"}>{z.live ? "Đang chạy" : z.pct > 0 ? "Lên" : "Xuống"}</span> <span className="whitespace-nowrap">{day(z.a)}–{day(z.b)}</span></td>
              <td className="text-right">{fmtInt(z.n)}</td><td className="text-right">{fmtVolume(z.vol)}</td><td className="text-right">{fmtPct(z.pct)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {supply.reads.map((x) => <p key={x} className="m-0 text-[13.5px] text-fg-2">{x}</p>)}
      <TwoReads demand={supply.if_demand} supply={supply.if_supply} />
    </>
  );
}

function Meter({ label, text, value, max, mean }: { label: string; text: string; value: number; max: number; mean?: number }) {
  return (
    <div className="grid grid-cols-[76px_1fr_76px] items-center gap-2 py-[3px] text-[12.5px]">
      <span className="text-muted">{label}</span>
      <span aria-hidden="true" className="relative h-1.5 rounded-full bg-raised">
        <span className="absolute inset-y-0 left-0 rounded-full bg-fg-2" style={{ width: `${Math.min(100, (value / max) * 100)}%` }} />
        {mean != null && <span className="absolute -inset-y-1 w-0.5 bg-event" style={{ left: `${(mean / max) * 100}%` }} />}
      </span>
      <span className="text-right font-semibold tabular-nums">{text}</span>
    </div>
  );
}

function Effort({ data, sessions, state, set }: Part & { sessions: NonNullable<WyckoffReading["sessions"]> }) {
  const i = state.bar, b = data.bars[i], s = sessions[i], read = data.session_reads[s.code];
  const y = (p: number) => 4 + ((b.h - p) / (b.h - b.l || 1)) * 84, up = b.c >= b.o;
  const kinds = data.structure.events.filter((e) => e.i === i).map((e) => e.kind).join(", ");
  const go = (d: number) => set({ bar: Math.max(1, Math.min(data.bars.length - 1, i + d)) });
  const arrow = "grid size-10 cursor-pointer place-items-center rounded-md border border-line-strong hover:bg-raised disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <>
      <div role="group" aria-label="Nến đáng đọc" className="flex flex-wrap gap-1.5">
        {data.notable?.map((k) => (
          <button key={k} type="button" aria-pressed={k === i} onClick={() => set({ bar: k })}
            className={cx("min-h-8 max-wide:min-h-10 cursor-pointer rounded-[5px] px-2 text-[12.5px] tabular-nums transition-colors", k === i ? "bg-attn font-semibold text-on-attn" : "bg-sunken hover:bg-raised")}>{fmtDateShort(data.bars[k].t)}</button>
        ))}
      </div>
      <div className="flex items-center justify-between gap-2">
        <h3 className="m-0 text-[15px] font-semibold tabular-nums">{fmtDate(b.t)}{kinds && `, ${kinds}`}</h3>
        <span className="flex gap-1.5">
          <button type="button" aria-label="Nến trước" disabled={i <= 1} onClick={() => go(-1)} className={arrow}><ChevronLeft aria-hidden="true" className="size-4" /></button>
          <button type="button" aria-label="Nến sau" disabled={i >= data.bars.length - 1} onClick={() => go(1)} className={arrow}><ChevronRight aria-hidden="true" className="size-4" /></button>
        </span>
      </div>
      <div className="grid grid-cols-[56px_1fr] gap-3 rounded-lg bg-sunken p-3">
        <svg width={56} height={92} aria-hidden="true" className={up ? "text-pos" : "text-neg"}>
          <line x1={24} x2={24} y1={4} y2={88} stroke="currentColor" strokeWidth={2} />
          <rect x={11} y={y(Math.max(b.o, b.c))} width={26} height={Math.max(2, Math.abs(y(b.o) - y(b.c)))} fill="currentColor" />
          <path d={`M42 ${y(b.c)}l9 -5v10z`} fill="var(--color-fg)" />
        </svg>
        <div>
          <Meter label="Khối lượng" text={`${fmtRatio(s.effort)} lần`} value={s.effort} max={3} mean={1} />
          <Meter label="Biên độ" text={s.spread == null ? "—" : `${fmtRatio(s.spread)} lần`} value={s.spread ?? 0} max={3} mean={1} />
          <Meter label="Đóng cửa" text={s.close_pos >= 0.67 ? "gần đỉnh" : s.close_pos <= 0.33 ? "gần đáy" : "ở giữa"} value={s.close_pos} max={1} />
          <Meter label="Giá đi được" text={fmtPct2(s.pct)} value={Math.abs(s.move)} max={3} mean={1} />
        </div>
      </div>
      <p className="m-0 text-xs text-muted">Vạch vàng là mức trung bình 20 nến.</p>
      <h3 className="m-0 text-[15px] font-semibold">{read.title}</h3>
      {read.reads ? (
        <><TwoReads demand={read.reads[0]} supply={read.reads[1]} /><p className="m-0 text-[13.5px] text-fg-2"><b className="font-semibold text-fg">Cách phân biệt.</b> {read.reads[2]}</p></>
      ) : <p className="m-0 text-[13.5px] text-fg-2">Không có gì lệch khỏi mức thường ngày. Đa số nến là như vậy, đừng cố tìm ý nghĩa.</p>}
      <p className="m-0 text-[13.5px] text-fg-2 tabular-nums">
        <b className="font-semibold text-fg">Các nến sau trả lời.</b>{" "}
        {s.after ? `Sau ${fmtInt(s.after.n)} nến, giá đóng cửa ${fmtPct(s.after.pct)}. Đáy ${fmtPrice(b.l)} của nến này ${s.after.low < b.l ? `đã bị thủng, xuống ${fmtPrice(s.after.low)}` : "vẫn giữ được"}. Đây là nhìn lại, lúc đó chưa ai biết.` : "Đây là nến mới nhất, chưa có nến sau để trả lời."}
      </p>
    </>
  );
}

function Composite({ composite, symbol, state, set }: Omit<Part, "data"> & { symbol: string; composite: NonNullable<WyckoffReading["composite"]> }) {
  const role = ROLES.find((r) => r.id === state.role) ?? ROLES[0], traces = composite[role.id];
  return (
    <>
      <Seg label="Vai" value={state.role} onChange={(r) => set({ role: r })} options={ROLES.map((r) => ({ id: r.id, label: r.label }))} />
      <p className="m-0 text-[13.5px] text-fg-2"><b className="font-semibold text-fg">Bạn cần</b> {role.need} <b className="font-semibold text-fg">Bạn lo</b> {role.fear}</p>
      {traces.length === 0 ? <p className="m-0 text-[13.5px] text-fg-2">{composite.text}</p> : (
        <>
          <h3 className="m-0 text-[15px] font-semibold">Dấu vết phải có, đối chiếu với {symbol}</h3>
          <ul className="m-0 grid list-none gap-2 p-0">
            {traces.map((t) => (
              <li key={t.label} className="grid grid-cols-[18px_1fr] gap-1.5 text-[13.5px]"><Mark on={t.met} tone={state.role === "buying" ? "text-pos" : "text-neg"} /><div>{t.label}<span className="block text-[12.5px] text-muted tabular-nums">{t.detail}</span></div></li>
            ))}
          </ul>
        </>
      )}
      <table className="w-full border-collapse text-[12.5px] text-muted">
        <thead><tr className="text-left [&>th]:border-b [&>th]:border-grid [&>th]:py-1.5 [&>th]:font-medium"><th className="w-12">Pha</th><th>{state.role === "buying" ? "Người đang gom" : "Người đang xả"}</th><th>Đám đông</th></tr></thead>
        <tbody>
          {role.phases.map(([p, big, crowd]) => (
            <tr key={p} aria-current={p === composite.phase ? "true" : undefined} className={cx("[&>td]:border-b [&>td]:border-grid [&>td]:py-1.5", p === composite.phase && "font-semibold text-fg")}><td>{p}</td><td>{big}</td><td>{crowd}</td></tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function Decision({ data, state, set }: Part) {
  const d = data.decision, a = data.hypotheses.find((h) => h.side === "demand"), b = data.hypotheses.find((h) => h.side === "supply");
  // Hệ thống không có vùng mua thì không mời kiểu mua nào; chưa mở kế hoạch hệ thống thì xét theo giả thuyết
  const open = data.range != null && a != null && !a.rejected && a.met >= (b?.met ?? 0);
  const offered = (id: "spring" | "lps") => (data.plans ? data.plans.items.some((p) => p.id === id) : open);
  const again = d?.confirm != null && d.invalidate != null ? `Xem lại khi giá đóng cửa trên ${fmtPrice(Math.max(d.confirm, d.invalidate))} hoặc dưới ${fmtPrice(Math.min(d.confirm, d.invalidate))}.` : "Xem lại khi có nền mới hoặc sự kiện mới được xác nhận.";
  const options = ([
    { id: "wait", title: "Đứng ngoài, chờ thêm", fit: "Hợp khi bạn thấy bằng chứng chưa đủ rõ.", cost: again },
    { id: "spring", title: "Thử nhỏ ở vùng Spring", fit: "Hợp khi bạn tin cung đã được hấp thụ.", cost: "Phải chấp nhận: kiểm chứng trên dữ liệu cũ chưa ủng hộ kiểu mua này." },
    { id: "lps", title: "Chờ LPS sau khi có SOS", fit: "Hợp khi bạn muốn thấy cầu thắng rồi mới vào.", cost: "Phải chấp nhận: giá cao hơn, và có thể không có nhịp lùi." },
  ] as const).filter((o) => o.id === "wait" || offered(o.id));
  return (
    <>
      <p className="m-0 text-[13.5px] text-fg-2 tabular-nums">
        {a && b && !a.rejected && !b.rejected && a.conditions.length > 0 && b.conditions.length > 0 && `Phía cầu đạt ${fmtInt(a.met)} trên ${fmtInt(a.conditions.length)} điều kiện, phía cung ${fmtInt(b.met)} trên ${fmtInt(b.conditions.length)}. `}
        Hệ thống không chọn thay bạn.{options.length === 1 && " Cấu trúc hiện tại chưa có điểm vào nào theo Wyckoff để cân nhắc."}
      </p>
      <div role="group" aria-label="Các lựa chọn" className="grid gap-2">
        {options.map((o) => (
          <button key={o.id} type="button" aria-pressed={o.id === state.option} onClick={() => set({ option: o.id })}
            className={cx("cursor-pointer rounded-lg border px-3.5 py-2.5 text-left transition-colors", o.id === state.option ? "border-attn bg-attn-soft" : "border-line-strong hover:bg-sunken")}>
            <b className="text-sm font-semibold">{o.title}</b><small className="mt-0.5 block text-[12.5px] text-fg-2">{o.fit}</small><small className="mt-0.5 block text-[12.5px] text-muted tabular-nums">{o.cost}</small>
          </button>
        ))}
      </div>
      <h3 className="m-0 text-[15px] font-semibold">Trước khi quyết định, tự hỏi</h3>
      <ul className="m-0 grid list-none gap-1.5 p-0 text-[13.5px] text-fg-2">{SELF_CHECK.map((q) => <li key={q}>{q}</li>)}</ul>
    </>
  );
}
