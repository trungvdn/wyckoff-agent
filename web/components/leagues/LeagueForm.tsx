"use client";

// Form tạo giải nhóm và sửa luật trước phiên đầu (#102, docs/private-league.md#trang-tạo-giải): một cột, chỉ hỏi tên,
// thời lượng, ngày khai mạc; luật chơi điền sẵn mặc định, tóm tắt thành một dòng, bấm Đổi luật mới mở ra. Lựa chọn, ngày
// kết thúc và hạn vào muộn lấy từ API; server kiểm tra lại mọi giá trị.
import { ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { errMessage } from "@/components/portfolio/orderFormBits";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { createLeague, setContestNickname, updateLeague } from "@/lib/api";
import { fmtDate, fmtInt, fmtVndWords, fmtWeekdayDate } from "@/lib/format";
import { leagueHref } from "@/lib/market";
import type { LeagueDetail, LeagueFormat, LeagueInput, LeagueOptions } from "@/lib/types";
import { DURATION_LABEL, FORMAT_HINT, FORMAT_LABEL } from "./leagueUi";

const MEMBER_CHOICES = [5, 10, 20, 30, 50];
const labelCls = "mb-2 block p-0 text-[15px] font-semibold text-fg";
const fieldCls = "rounded-[10px] border bg-sunken px-3.5 text-fg placeholder:text-muted focus-visible:outline-2 focus-visible:outline-pos";
/** "100 triệu đ": đủ ngắn cho ba ô trên điện thoại */
const capitalText = (vnd: number) => fmtVndWords(vnd).replace("đồng", "đ");

function Choices<T extends string | number | null>({ name, label, value, items, onChange, cols }: {
  name: string; label: string; value: T; items: { value: T; label: string; sub?: string }[]; onChange: (v: T) => void; cols: string;
}) {
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className={labelCls}>{label}</legend>
      <div className={cx("grid gap-2 sm:gap-2.5", cols)}>
        {items.map((it) => (
          <label key={String(it.value)} className={cx("relative grid min-h-[50px] cursor-pointer place-content-center rounded-[10px] border px-2 py-1.5 text-center text-[15px] leading-snug font-semibold tabular-nums transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-pos",
            it.value === value ? "border-pos bg-pos-soft text-fg shadow-[inset_0_0_0_1px_var(--color-pos)]" : "border-line-strong text-fg hover:border-muted")}>
            <input type="radio" name={name} className="sr-only" checked={it.value === value} onChange={() => onChange(it.value)} />
            {it.label}
            {it.sub && <span className={cx("text-[13px] font-medium", it.value === value ? "text-fg-2" : "text-muted")}>{it.sub}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Lỗi ngay dưới ô nhập */
function FieldError({ id, text }: { id: string; text?: string }) {
  return text ? <p id={id} role="alert" className="m-0 mt-1.5 text-sm text-neg">{text}</p> : null;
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
  const [open, setOpen] = useState(Boolean(league));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ field?: "name" | "nick"; text: string } | null>(null);
  const nameRef = useRef<HTMLInputElement>(null), nickRef = useRef<HTMLInputElement>(null);
  const set = <K extends keyof LeagueInput>(k: K, x: LeagueInput[K]) => { setV((s) => ({ ...s, [k]: x })); setError(null); };
  const askNick = !league && !nickname;
  const blocked = league ? null : options.blocked;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const name = v.name.trim();
    if (name.length < options.name_len[0]) {
      setError({ field: "name", text: `Đặt tên từ ${options.name_len[0]} tới ${options.name_len[1]} ký tự.` });
      nameRef.current?.focus();
      return;
    }
    if (askNick && !nick.trim()) {
      setError({ field: "nick", text: "Đặt biệt danh để bạn bè nhận ra bạn." });
      nickRef.current?.focus();
      return;
    }
    setBusy(true);
    let step: "nick" | undefined = askNick ? "nick" : undefined;
    try {
      if (askNick) await setContestNickname(nick.trim());
      step = undefined;
      const body = { ...v, name, description: v.description?.trim() || null, ...(from ? { rematch: from.code } : {}) };
      const saved = league ? await updateLeague(league.code, body) : await createLeague(body);
      if (onSaved) onSaved(saved);
      else router.push(leagueHref(saved.code));
    } catch (err) {
      setError({ field: step, text: errMessage(err, league ? "Không lưu được luật giải." : "Không tạo được giải.").message });
      if (step) nickRef.current?.focus();
      setBusy(false);
    }
  }

  const plan = v.start ? options.schedule[v.start]?.[v.duration] : undefined;
  const members = MEMBER_CHOICES.includes(v.max_members) ? MEMBER_CHOICES : [...MEMBER_CHOICES, v.max_members].sort((a, b) => a - b);
  const rules = [FORMAT_LABEL[v.format], `vốn ${capitalText(v.capital)}`, v.max_weight_pct == null ? "không giới hạn tỷ trọng" : `tối đa ${fmtInt(v.max_weight_pct)}% một mã`,
    `tối đa ${fmtInt(v.max_members)} người`, v.late_join ? "cho vào muộn" : "không vào muộn"];
  const nameError = error?.field === "name" ? error.text : undefined, nickError = error?.field === "nick" ? error.text : undefined;

  return (
    <form onSubmit={submit} noValidate className="mx-auto flex w-full max-w-[680px] flex-col gap-4">
      {from && (
        <p role="note" className="m-0 rounded-xl border border-line bg-sunken px-4 py-3 text-sm text-fg-2 tabular-nums">
          Giải mới cho nhóm <span className="font-semibold text-fg">{from.name}</span>: luật điền sẵn như giải cũ. Tạo xong, {fmtInt(Math.max(0, from.members - 1))} thành viên còn lại nhận thông báo kèm link mời; mỗi người tự vào và đồng ý luật.
        </p>
      )}
      {blocked && <p role="status" className="m-0 rounded-xl border border-notice-warn/50 bg-notice-warn/10 px-4 py-3 text-sm text-fg tabular-nums">{blocked}</p>}
      <div className="game-card relative flex min-w-0 flex-col gap-6 rounded-2xl p-4 sm:p-7">
        <div>
          <label htmlFor="lf-name" className={labelCls}>Tên giải</label>
          <input ref={nameRef} id="lf-name" value={v.name} onChange={(e) => set("name", e.target.value)} maxLength={options.name_len[1]} autoComplete="off"
            placeholder="Ví dụ: Hội cà phê sáng" aria-invalid={Boolean(nameError)} aria-describedby={nameError ? "lf-name-e" : undefined}
            className={cx(fieldCls, "h-[54px] w-full text-lg font-semibold", nameError ? "border-neg" : "border-line-strong")} />
          <FieldError id="lf-name-e" text={nameError} />
        </div>
        {askNick && (
          <div>
            <label htmlFor="lf-nick" className={labelCls}>Biệt danh của bạn</label>
            <input ref={nickRef} id="lf-nick" value={nick} onChange={(e) => { setNick(e.target.value); setError(null); }} maxLength={20} autoComplete="off" placeholder="Lua_mua"
              aria-invalid={Boolean(nickError)} aria-describedby={nickError ? "lf-nick-e lf-nick-h" : "lf-nick-h"} className={cx(fieldCls, "h-12 w-full text-base", nickError ? "border-neg" : "border-line-strong")} />
            <FieldError id="lf-nick-e" text={nickError} />
            <p id="lf-nick-h" className="m-0 mt-1.5 text-sm text-muted">Hiện trên bảng xếp hạng. Dài 3 – 20 ký tự: chữ, số, dấu gạch dưới.</p>
          </div>
        )}
        <Choices name="duration" label="Chơi trong bao lâu?" cols="grid-cols-3" value={v.duration} onChange={(x) => set("duration", x)}
          items={options.durations.map((d) => ({ value: d.value, label: DURATION_LABEL[d.value], sub: `${fmtInt(d.sessions)} phiên` }))} />
        <div>
          <label htmlFor="lf-start" className={labelCls}>Khai mạc</label>
          <select id="lf-start" value={v.start ?? ""} onChange={(e) => set("start", e.target.value)} className={cx(fieldCls, "h-12 w-full border-line-strong text-base tabular-nums")}>
            {startDays.map((d) => <option key={d} value={d}>{fmtWeekdayDate(d)}{d === options.start_days[0] ? " (kế tiếp)" : ""}</option>)}
          </select>
          <p aria-live="polite" className="m-0 mt-2 text-sm text-muted tabular-nums">
            {plan && <>Kết thúc sau phiên <span className="font-semibold text-fg">{fmtDate(plan.end)}</span>.</>}
            {v.duration === "week" && " Cổ phiếu mua phiên 1 tới 13:00 phiên 3 mới bán được (T+2)."}
          </p>
        </div>

        <div className="border-y border-line">
          <button type="button" aria-expanded={open} aria-controls="lf-rules" onClick={() => setOpen(!open)}
            className="flex w-full cursor-pointer items-center justify-between gap-4 py-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos">
            <span className="min-w-0">
              <span className="block text-[15px] font-semibold text-fg">Luật chơi</span>
              <span className="mt-0.5 block text-sm text-muted tabular-nums">{rules.join(" · ")}</span>
            </span>
            <span className="inline-flex flex-none items-center gap-1 text-sm font-semibold text-pos">
              {open ? "Thu gọn" : "Đổi luật"}<ChevronDown className={cx("size-4 transition-transform motion-reduce:transition-none", open && "rotate-180")} aria-hidden />
            </span>
          </button>
          <div id="lf-rules" hidden={!open}>
            <div className="flex flex-col gap-6 pt-2 pb-6">
              <div>
                <Choices name="format" label="Cách xếp hạng" cols="grid-cols-2" value={v.format} onChange={(x) => set("format", x)}
                  items={(["score", "roi"] as LeagueFormat[]).map((f) => ({ value: f, label: FORMAT_LABEL[f] }))} />
                <p className="m-0 mt-2 text-sm text-muted">{FORMAT_HINT[v.format]}</p>
              </div>
              <Choices name="capital" label="Vốn ảo mỗi người" cols="grid-cols-3" value={v.capital} onChange={(x) => set("capital", x)}
                items={options.capitals.map((c) => ({ value: c, label: capitalText(c) }))} />
              <Choices name="weight" label="Tỷ trọng tối đa một mã" cols="grid-cols-2 sm:grid-cols-4" value={v.max_weight_pct} onChange={(x) => set("max_weight_pct", x)}
                items={[...options.weights].sort((a, b) => (a ?? 101) - (b ?? 101)).map((w) => ({ value: w, label: w == null ? "Không giới hạn" : `${fmtInt(w)}%` }))} />
              <div className="flex items-center justify-between gap-4">
                <label htmlFor="lf-members" className="text-[15px] font-semibold text-fg">Số người tối đa</label>
                <select id="lf-members" value={v.max_members} onChange={(e) => set("max_members", Number(e.target.value))} className={cx(fieldCls, "h-12 w-32 flex-none border-line-strong text-base tabular-nums")}>
                  {members.map((n) => <option key={n} value={n}>{fmtInt(n)} người</option>)}
                </select>
              </div>
              <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4 rounded-lg has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4 has-[:focus-visible]:outline-pos">
                <span>
                  <span className="block text-[15px] font-semibold text-fg">Cho vào muộn</span>
                  <span className="block text-[13px] text-muted tabular-nums">{!v.late_join ? "Chỉ vào được trước khi khai mạc" : plan ? `Tới hết phiên ngày ${fmtDate(plan.late)}` : "Tới hết 1/4 số phiên"}</span>
                </span>
                <span className="relative flex-none">
                  <input type="checkbox" role="switch" checked={v.late_join} onChange={(e) => set("late_join", e.target.checked)} className="sr-only" />
                  <span aria-hidden className={cx("block h-[26px] w-[46px] rounded-full transition-colors", v.late_join ? "bg-pos" : "bg-line-strong")}>
                    <span className={cx("block size-5 translate-y-[3px] rounded-full bg-surface shadow transition-transform motion-reduce:transition-none", v.late_join ? "translate-x-[23px]" : "translate-x-[3px]")} />
                  </span>
                </span>
              </label>
              <div>
                <label htmlFor="lf-desc" className={labelCls}>Lời nhắn cho bạn bè <span className="font-normal text-muted">(không bắt buộc)</span></label>
                <textarea id="lf-desc" value={v.description ?? ""} onChange={(e) => set("description", e.target.value)} maxLength={options.description_max} rows={2}
                  className={cx(fieldCls, "block w-full border-line-strong py-2.5 text-base")} />
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          {error && !error.field && <p role="alert" className="m-0 text-sm text-neg">{error.text}</p>}
          <div className="flex gap-3">
            {league && <Button variant="ghost" className="min-h-[54px] flex-none" onClick={() => onSaved?.(league)}>Hủy sửa</Button>}
            <button type="submit" disabled={busy || Boolean(blocked)}
              className={cx("inline-flex h-[54px] min-w-0 flex-1 items-center justify-center rounded-[10px] text-base font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos",
                blocked ? "cursor-not-allowed bg-raised text-muted" : "cursor-pointer bg-pos text-on-pos hover:bg-pos-hover disabled:cursor-progress disabled:opacity-70")}>
              {league ? (busy ? "Đang lưu…" : "Lưu luật") : busy ? "Đang tạo giải…" : "Tạo giải và lấy mã mời"}
            </button>
          </div>
          <p className="m-0 text-center text-[13px] text-muted">
            {league ? "Đổi luật thì thành viên khác cần đồng ý lại trước phiên đầu." : "Luật sửa được tới trước phiên đầu. Tiền ảo, không có giải thưởng."}
          </p>
        </div>
      </div>
    </form>
  );
}
