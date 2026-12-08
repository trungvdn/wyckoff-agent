"use client";

// Form tạo giải nhóm và sửa luật trước phiên đầu (#102, docs/private-league.md#luồng): 4 bước Tên, Thời gian, Vốn và
// luật, Thể thức dạng thẻ chọn. Khi tạo, cột phải là thẻ xem trước dính (giải sẽ trông thế nào ở Sảnh Giải nhóm) kèm nút
// Tạo giải ngay. Lựa chọn (thời lượng, vốn, tỷ trọng, ngày bắt đầu) lấy từ API; server kiểm tra lại mọi giá trị.
import { MotionConfig, motion } from "framer-motion";
import { CalendarDays, Check, Crown, Gauge, ShieldCheck, Target, Timer, TrendingUp, Users, Wallet, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { errMessage, inputCls } from "@/components/portfolio/OrderTicket";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { createLeague, setContestNickname, updateLeague } from "@/lib/api";
import { fmtCompactVnd, fmtDate, fmtInt, fmtWeekdayDate } from "@/lib/format";
import { leagueHref } from "@/lib/market";
import type { LeagueDetail, LeagueFormat, LeagueInput, LeagueOptions } from "@/lib/types";
import { DURATION_LABEL, FORMAT_HINT, FORMAT_LABEL, LeagueCrest, VIRTUAL_NOTE } from "./leagueUi";

const panel = "game-card relative flex min-w-0 flex-col gap-4 rounded-2xl p-4 sm:p-5";

/** Thẻ chọn: viền sáng, nền ngọc mờ và dấu tích khi được chọn; viền chọn trượt giữa các thẻ (layoutId) */
function Option({ group, on, children, onPick, className }: { group: string; on: boolean; children: React.ReactNode; onPick: () => void; className?: string }) {
  return (
    <label className={cx("relative flex min-h-12 cursor-pointer items-center justify-center rounded-xl border px-3 py-2 text-sm font-semibold transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-pos",
      on ? "border-transparent text-fg" : "border-fg/10 bg-game-elev-2 text-fg-2 hover:border-fg/25 hover:text-fg", className)}>
      <input type="radio" name={group} className="sr-only" checked={on} onChange={onPick} />
      {on && (
        <motion.span layoutId={`opt-${group}`} transition={{ type: "spring", stiffness: 520, damping: 38 }} aria-hidden
          className="absolute inset-0 rounded-xl border border-pos bg-pos/12 shadow-[0_0_20px_-8px_var(--color-pos)]" />
      )}
      {on && <span aria-hidden className="absolute top-1.5 right-1.5 grid size-4 place-items-center rounded-full bg-pos text-on-pos"><Check className="size-3" strokeWidth={3} /></span>}
      <span className="relative tabular-nums">{children}</span>
    </label>
  );
}

function Choices<T extends string | number | null>({ name, label, value, items, onChange, cols = "grid-cols-3" }: {
  name: string; label: string; value: T; items: { value: T; label: React.ReactNode }[]; onChange: (v: T) => void; cols?: string;
}) {
  return (
    <fieldset className="m-0 flex flex-col border-0 p-0">
      <legend className="mb-2 p-0 text-[13px] text-muted">{label}</legend>
      <div className={cx("grid gap-2", cols)}>
        {items.map((it) => <Option key={String(it.value)} group={name} on={it.value === value} onPick={() => onChange(it.value)}>{it.label}</Option>)}
      </div>
    </fieldset>
  );
}

/** Tiêu đề bước: số bước trong ô, tên bước, câu phụ */
function Step({ n, id, title, hint, done }: { n: number; id: string; title: string; hint?: string; done?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <span className={cx("grid size-8 shrink-0 place-items-center rounded-lg border font-mono text-sm font-bold tabular-nums transition-colors",
        done ? "border-pos/60 bg-pos/15 text-pos" : "border-fg/15 bg-game-elev-3 text-fg-2")}>{done ? <Check className="size-4" strokeWidth={3} aria-hidden /> : n}</span>
      <span className="min-w-0">
        <h2 id={id} className="m-0 text-base font-bold text-fg">{title}</h2>
        {hint && <p className="m-0 text-xs text-muted">{hint}</p>}
      </span>
    </div>
  );
}

const FORMAT_LOOK: Record<LeagueFormat, { icon: LucideIcon; parts: [string, string][]; tone: string }> = {
  score: { icon: ShieldCheck, tone: "from-pos/45 to-pos/10 text-pos", parts: [["Hiệu suất so với VN-Index", "50"], ["Kiểm soát sụt giảm", "30"], ["Kỷ luật quy tắc bán", "20"]] },
  roi: { icon: TrendingUp, tone: "from-game-accent/45 to-game-accent/10 text-game-accent", parts: [["ROI thuần", "100%"], ["Bằng ROI: sụt giảm thấp hơn", "phụ"]] },
};

/** Thẻ xem trước trực tiếp: cùng bố cục với thẻ ở Sảnh Giải nhóm, cập nhật theo từng lựa chọn */
function Preview({ v, sessions, nick }: { v: LeagueInput; sessions: number; nick: string }) {
  const name = v.name.trim() || "Tên giải của bạn";
  const rows: [LucideIcon, string, React.ReactNode][] = [
    [Wallet, "Vốn mỗi người", fmtCompactVnd(v.capital)],
    [CalendarDays, "Khai mạc", v.start ? fmtDate(v.start) : "—"],
    [Timer, "Số phiên", `${fmtInt(sessions)} phiên`],
    [Users, "Tối đa", `${fmtInt(v.max_members)} người`],
  ];
  return (
    <div className="game-card relative flex flex-col gap-4 overflow-hidden rounded-2xl p-4 shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-event)_30%,transparent),0_22px_48px_-26px_var(--color-event)] before:absolute before:inset-x-0 before:top-0 before:h-[3px] before:bg-event before:content-[''] sm:p-5">
      <div className="flex items-start gap-3">
        <LeagueCrest name={name} status="upcoming" />
        <div className="min-w-0 flex-1">
          <p className={cx("m-0 truncate text-base font-bold", v.name.trim() ? "text-fg" : "text-faint")}>{name}</p>
          <p className="m-0 mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
            <motion.span key={v.format} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}>{FORMAT_LABEL[v.format]}</motion.span>
            <span className="inline-flex items-center gap-1 text-medal-gold-fg"><Crown className="size-3" aria-hidden />{nick || "Chủ giải"}</span>
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-event/40 bg-event-soft px-2.5 py-1 text-xs font-medium whitespace-nowrap text-event">
          <span className="size-1.5 rounded-full bg-event" aria-hidden />Sảnh chờ
        </span>
      </div>
      {v.description?.trim() && <p className="m-0 line-clamp-2 text-[13px] text-fg-2">{v.description}</p>}
      <dl className="m-0 grid grid-cols-2 gap-2">
        {rows.map(([Icon, k, val]) => (
          <div key={k} className="min-w-0 rounded-xl border border-fg/8 bg-game-elev-2 px-3 py-2.5">
            <dt className="flex items-center gap-1.5 text-[11px] text-muted"><Icon className="size-3.5 text-faint" strokeWidth={1.75} aria-hidden />{k}</dt>
            <dd className="m-0 mt-1 font-mono text-sm font-semibold text-fg tabular-nums">{val}</dd>
          </div>
        ))}
      </dl>
      <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0 text-xs">
        <li className="inline-flex items-center gap-1 rounded-full border border-fg/10 bg-game-elev-2 px-2.5 py-1 text-fg-2 tabular-nums"><Gauge className="size-3.5 text-faint" aria-hidden />
          {v.max_weight_pct == null ? "Không giới hạn tỷ trọng" : `Tối đa ${fmtInt(v.max_weight_pct)}% một mã`}</li>
        <li className="inline-flex items-center gap-1 rounded-full border border-fg/10 bg-game-elev-2 px-2.5 py-1 text-fg-2">{v.late_join ? "Cho vào muộn" : "Chỉ vào trước phiên đầu"}</li>
      </ul>
    </div>
  );
}

export function LeagueForm({ options, nickname, league, from, onSaved }: {
  options: LeagueOptions;
  /** Biệt danh đang dùng; null thì form hỏi biệt danh (chỉ khi tạo) */
  nickname: string | null;
  /** Có thì form sửa giải này (trước phiên đầu) */
  league?: LeagueDetail;
  /** Giải đã kết thúc để mời lại nhóm: điền sẵn luật, thành viên cũ nhận thông báo sau khi tạo */
  from?: LeagueDetail;
  onSaved?: (lg: LeagueDetail) => void;
}) {
  const base = league ?? from;
  const router = useRouter();
  const startDays = league && !options.start_days.includes(league.start_day) ? [league.start_day, ...options.start_days] : options.start_days;
  const [v, setV] = useState<LeagueInput>({
    name: league?.name ?? "",          // mời lại: tên mới để trống, tránh hai giải trùng tên
    description: base?.description ?? "",
    duration: base?.duration ?? "month",
    start: league?.start_day ?? startDays[0] ?? null,
    capital: base?.capital ?? options.capitals[0],
    format: base?.format ?? "score",
    max_weight_pct: base ? base.max_weight_pct : 30,
    late_join: base?.late_join ?? true,
    max_members: base?.max_members ?? options.members[1],
  });
  const [nick, setNick] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof LeagueInput>(k: K, x: LeagueInput[K]) => { setV((s) => ({ ...s, [k]: x })); setError(null); };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const name = v.name.trim();
    if (name.length < options.name_len[0]) { setError(`Tên giải dài ${options.name_len[0]} – ${options.name_len[1]} ký tự.`); return; }
    if (!league && !nickname && !nick.trim()) { setError("Đặt biệt danh trước khi tạo giải."); return; }
    setBusy(true);
    try {
      if (!league && !nickname) await setContestNickname(nick.trim());
      const body = { ...v, name, description: v.description?.trim() || null, ...(from ? { rematch: from.code } : {}) };
      const saved = league ? await updateLeague(league.code, body) : await createLeague(body);
      if (onSaved) onSaved(saved);
      else router.push(leagueHref(saved.code));
    } catch (err) {
      setError(errMessage(err, league ? "Không lưu được luật giải." : "Không tạo được giải.").message);
      setBusy(false);
    }
  }

  const durationSessions = Object.fromEntries(options.durations.map((d) => [d.value, d.sessions]));
  const nameOk = v.name.trim().length >= options.name_len[0];
  const errorLine = <p role={error ? "alert" : undefined} className={cx("m-0 min-h-5 text-[13px] text-neg", !error && "invisible")}>{error ?? "—"}</p>;

  const steps = (
    <div className="flex min-w-0 flex-col gap-4">
      {from && (
        <p role="note" className="m-0 rounded-xl border border-fg/10 bg-game-elev-2 px-4 py-3 text-sm text-fg-2">
          Giải mới cho nhóm <span className="font-semibold text-fg">{from.name}</span>: luật điền sẵn như giải cũ. Tạo xong, {fmtInt(Math.max(0, from.members - 1))} thành viên còn lại nhận thông báo kèm link mời; mỗi người tự vào và đồng ý luật.
        </p>
      )}
      <section aria-labelledby="lf-name-h" className={panel}>
        <Step n={1} id="lf-name-h" title="Tên giải" hint="Tên hiện trên thẻ giải và trang mời" done={nameOk} />
        {!league && !nickname && (
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] text-muted">Biệt danh của bạn trên bảng xếp hạng (3 – 20 ký tự: chữ, số, dấu gạch dưới)</span>
            <input value={nick} onChange={(e) => { setNick(e.target.value); setError(null); }} maxLength={20} autoComplete="off" placeholder="Lua_mua" className={inputCls} />
          </label>
        )}
        <label className="flex flex-col gap-1.5">
          <span className="flex justify-between text-[13px] text-muted">
            <span>Tên ({options.name_len[0]} – {options.name_len[1]} ký tự)</span>
            <span className="font-mono tabular-nums">{fmtInt(v.name.length)}/{fmtInt(options.name_len[1])}</span>
          </span>
          <input value={v.name} onChange={(e) => set("name", e.target.value)} maxLength={options.name_len[1]} autoComplete="off"
            placeholder="Hội Săn Spring K12" className={cx(inputCls, "h-12 text-base font-semibold")} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] text-muted">Mô tả, không bắt buộc (tối đa {fmtInt(options.description_max)} ký tự)</span>
          <textarea value={v.description ?? ""} onChange={(e) => set("description", e.target.value)} maxLength={options.description_max} rows={2}
            className={cx(inputCls, "h-auto py-2.5")} />
        </label>
      </section>

      <section aria-labelledby="lf-time-h" className={panel}>
        <Step n={2} id="lf-time-h" title="Thời gian" hint={`Giải chạy ${fmtInt(durationSessions[v.duration])} phiên giao dịch từ phiên đầu`} />
        <Choices name="duration" label="Thời lượng" value={v.duration} onChange={(x) => set("duration", x)}
          items={options.durations.map((d) => ({ value: d.value, label: <span className="flex flex-col items-center leading-tight">{DURATION_LABEL[d.value]}<span className="font-mono text-xs font-medium text-muted">{fmtInt(d.sessions)} phiên</span></span> }))} />
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] text-muted">Phiên đầu (khai mạc 09:00)</span>
          <select value={v.start ?? ""} onChange={(e) => set("start", e.target.value)} className={cx(inputCls, "h-12 tabular-nums")}>
            {startDays.map((d) => <option key={d} value={d}>{fmtWeekdayDate(d)}</option>)}
          </select>
        </label>
      </section>

      <section aria-labelledby="lf-rules-h" className={panel}>
        <Step n={3} id="lf-rules-h" title="Vốn và luật" hint="Mọi người nhận cùng số vốn tiền ảo, cấp một lần" />
        <Choices name="capital" label="Vốn ảo mỗi người" value={v.capital} onChange={(x) => set("capital", x)}
          items={options.capitals.map((c) => ({ value: c, label: <span className="font-mono">{fmtCompactVnd(c)}</span> }))} />
        <Choices name="weight" label="Tỷ trọng tối đa một mã (% tổng tài sản)" value={v.max_weight_pct} onChange={(x) => set("max_weight_pct", x)}
          cols="grid-cols-2 sm:grid-cols-4"
          items={options.weights.map((w) => ({ value: w, label: w == null ? "Không giới hạn" : <span className="font-mono">{fmtInt(w)}%</span> }))} />
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={cx("flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-3 text-sm transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-pos",
            v.late_join ? "border-pos/50 bg-pos/10 text-fg" : "border-fg/10 bg-game-elev-2 text-fg-2")}>
            <input type="checkbox" checked={v.late_join} onChange={(e) => set("late_join", e.target.checked)} className="sr-only" />
            <span aria-hidden className={cx("relative h-5 w-9 shrink-0 rounded-full transition-colors", v.late_join ? "bg-pos" : "bg-fg/20")}>
              <span className={cx("absolute top-0.5 size-4 rounded-full bg-fg transition-[left]", v.late_join ? "left-[18px]" : "left-0.5")} />
            </span>
            Cho vào muộn (tới hết 1/4 số phiên)
          </label>
          <label className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-fg/10 bg-game-elev-2 px-3 text-sm">
            <span className="whitespace-nowrap text-fg-2">Thành viên tối đa</span>
            <input type="number" inputMode="numeric" min={options.members[0]} max={options.members[1]} value={v.max_members}
              onChange={(e) => set("max_members", Math.round(Number(e.target.value) || 0))} className={cx(inputCls, "h-9 w-20 max-w-20 shrink-0 text-right font-mono tabular-nums")} />
          </label>
        </div>
      </section>

      <section aria-labelledby="lf-format-h" className={panel}>
        <Step n={4} id="lf-format-h" title="Thể thức" hint="Cách bảng xếp hạng tính điểm sau mỗi phiên" />
        <fieldset className="m-0 grid gap-3 border-0 p-0 sm:grid-cols-2">
          <legend className="sr-only">Thể thức xếp hạng</legend>
          {(["score", "roi"] as LeagueFormat[]).map((f) => {
            const on = v.format === f;
            const look = FORMAT_LOOK[f];
            const Icon = look.icon;
            return (
              <label key={f} className={cx("relative flex cursor-pointer flex-col gap-3 rounded-2xl border p-4 transition-[border-color,background-color,box-shadow] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-pos",
                on ? "border-pos bg-pos/10 shadow-[0_0_28px_-12px_var(--color-pos)]" : "border-fg/10 bg-game-elev-2 hover:border-fg/25")}>
                <input type="radio" name="format" checked={on} onChange={() => set("format", f)} className="sr-only" />
                <span className="flex items-center gap-3">
                  <span className={cx("grid size-10 shrink-0 place-items-center rounded-xl bg-linear-to-b shadow-[inset_0_1px_0_rgb(255_255_255/0.25)]", look.tone)}><Icon className="size-5" strokeWidth={2.2} aria-hidden /></span>
                  <span className="flex-1 text-[15px] font-bold text-fg">{FORMAT_LABEL[f]}</span>
                  <span aria-hidden className={cx("grid size-5 place-items-center rounded-full border-2 transition-colors", on ? "border-pos bg-pos text-on-pos" : "border-fg/25")}>
                    {on && <Check className="size-3" strokeWidth={3.5} />}
                  </span>
                </span>
                <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[13px]">
                  {look.parts.map(([k, pts]) => (
                    <li key={k} className="flex items-center justify-between gap-2 border-b border-dashed border-fg/10 pb-1 last:border-0">
                      <span className="flex items-center gap-1.5 text-fg-2"><Target className="size-3 text-faint" aria-hidden />{k}</span>
                      <span className="font-mono font-semibold text-fg tabular-nums">{pts}</span>
                    </li>
                  ))}
                </ul>
                <span className="text-xs leading-snug text-muted">{FORMAT_HINT[f]}</span>
              </label>
            );
          })}
        </fieldset>
      </section>
    </div>
  );

  // Sửa luật trong trang giải: một cột, không có thẻ xem trước
  if (league) {
    return (
      <MotionConfig reducedMotion="user">
        <form onSubmit={submit} className="flex max-w-[820px] flex-col gap-4" noValidate>
          {steps}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
            <div className="flex-1">{errorLine}</div>
            <Button variant="ghost" onClick={() => onSaved?.(league)}>Hủy sửa</Button>
            <Button type="submit" disabled={busy}>Lưu luật</Button>
          </div>
          <p className="m-0 text-xs text-muted">Đổi luật thì thành viên khác cần đồng ý lại trước phiên đầu.</p>
        </form>
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <form onSubmit={submit} noValidate className="grid items-start gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(300px,3fr)]">
        {steps}
        <aside aria-label="Xem trước thẻ giải" className="flex flex-col gap-3 lg:sticky lg:top-4">
          <p className="m-0 text-[13px] font-semibold text-fg-2">Xem trước ở Sảnh Giải nhóm</p>
          <Preview v={v} sessions={durationSessions[v.duration] ?? 0} nick={nickname ?? nick.trim()} />
          {errorLine}
          <button type="submit" disabled={busy}
            className="inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-pos text-[15px] font-bold text-on-pos shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-pos)_60%,transparent),0_10px_30px_-8px_var(--color-pos)] transition-[background-color,box-shadow] hover:bg-pos-hover hover:shadow-[0_0_0_1px_var(--color-pos),0_12px_38px_-6px_var(--color-pos)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos disabled:cursor-progress disabled:opacity-70">
            {busy ? "Đang tạo giải…" : "Tạo giải ngay →"}
          </button>
          <p className="m-0 text-xs leading-snug text-muted">Tạo xong bạn vào sảnh chờ để lấy mã mời. Luật sửa được tới trước phiên đầu. {VIRTUAL_NOTE}</p>
        </aside>
      </form>
    </MotionConfig>
  );
}
