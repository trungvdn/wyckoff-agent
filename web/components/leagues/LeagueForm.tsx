"use client";

// Form tạo giải nhóm và sửa luật trước phiên đầu (#102, docs/private-league.md#luồng): 4 khối Tên, Thời gian, Vốn và
// luật, Thể thức. Lựa chọn (thời lượng, vốn, tỷ trọng, ngày bắt đầu) lấy từ API; server kiểm tra lại mọi giá trị.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { errMessage, inputCls } from "@/components/portfolio/OrderTicket";
import { Button } from "@/components/ui/Button";
import { Card, Eyebrow, cx } from "@/components/ui/Card";
import { createLeague, setContestNickname, updateLeague } from "@/lib/api";
import { fmtCompactVnd, fmtInt, fmtWeekdayDate } from "@/lib/format";
import { leagueHref } from "@/lib/market";
import type { LeagueDetail, LeagueFormat, LeagueInput, LeagueOptions } from "@/lib/types";
import { DURATION_LABEL, FORMAT_HINT, FORMAT_LABEL } from "./leagueUi";

const choice = "flex min-h-11 cursor-pointer items-center justify-center rounded-lg border px-3 text-sm font-medium transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-pos";
const choiceOn = "border-pos bg-pos-soft text-fg";
const choiceOff = "border-line-strong text-fg-2 hover:border-muted";

function Choices<T extends string | number | null>({ name, label, value, items, onChange, cols = "grid-cols-3" }: {
  name: string; label: string; value: T; items: { value: T; label: string }[]; onChange: (v: T) => void; cols?: string;
}) {
  return (
    <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
      <legend className="mb-1.5 p-0 text-[13px] text-muted">{label}</legend>
      <div className={cx("grid gap-2", cols)}>
        {items.map((it) => (
          <label key={String(it.value)} className={cx(choice, it.value === value ? choiceOn : choiceOff)}>
            <input type="radio" name={name} className="sr-only" checked={it.value === value} onChange={() => onChange(it.value)} />
            {it.label}
          </label>
        ))}
      </div>
    </fieldset>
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
  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      {from && (
        <p role="note" className="m-0 rounded-lg border border-line bg-raised px-4 py-3 text-sm text-fg-2">
          Giải mới cho nhóm <span className="font-semibold text-fg">{from.name}</span>: luật điền sẵn như giải cũ. Tạo xong, {fmtInt(Math.max(0, from.members - 1))} thành viên còn lại nhận thông báo kèm link mời; mỗi người tự vào và đồng ý luật.
        </p>
      )}
      <Card labelledBy="lf-name-h">
        <Eyebrow id="lf-name-h">1. Tên giải</Eyebrow>
        {!league && !nickname && (
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] text-muted">Biệt danh của bạn trên bảng xếp hạng (3 – 20 ký tự: chữ, số, dấu gạch dưới)</span>
            <input value={nick} onChange={(e) => { setNick(e.target.value); setError(null); }} maxLength={20} autoComplete="off" placeholder="Lua_mua" className={inputCls} />
          </label>
        )}
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] text-muted">Tên ({options.name_len[0]} – {options.name_len[1]} ký tự)</span>
          <input value={v.name} onChange={(e) => set("name", e.target.value)} maxLength={options.name_len[1]} autoComplete="off"
            placeholder="Hội Săn Spring K12" className={inputCls} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] text-muted">Mô tả, không bắt buộc (tối đa {fmtInt(options.description_max)} ký tự)</span>
          <textarea value={v.description ?? ""} onChange={(e) => set("description", e.target.value)} maxLength={options.description_max} rows={2}
            className={cx(inputCls, "h-auto py-2.5")} />
        </label>
      </Card>

      <Card labelledBy="lf-time-h">
        <Eyebrow id="lf-time-h">2. Thời gian</Eyebrow>
        <Choices name="duration" label="Thời lượng" value={v.duration} onChange={(x) => set("duration", x)}
          items={options.durations.map((d) => ({ value: d.value, label: `${DURATION_LABEL[d.value]} · ${fmtInt(d.sessions)} phiên` }))} />
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] text-muted">Phiên đầu (giải chạy {fmtInt(durationSessions[v.duration])} phiên giao dịch từ ngày này)</span>
          <select value={v.start ?? ""} onChange={(e) => set("start", e.target.value)} className={inputCls}>
            {startDays.map((d) => <option key={d} value={d}>{fmtWeekdayDate(d)}</option>)}
          </select>
        </label>
      </Card>

      <Card labelledBy="lf-rules-h">
        <Eyebrow id="lf-rules-h">3. Vốn và luật</Eyebrow>
        <Choices name="capital" label="Vốn ảo mỗi người" value={v.capital} onChange={(x) => set("capital", x)}
          items={options.capitals.map((c) => ({ value: c, label: fmtCompactVnd(c) }))} />
        <Choices name="weight" label="Tỷ trọng tối đa một mã (% tổng tài sản)" value={v.max_weight_pct} onChange={(x) => set("max_weight_pct", x)}
          cols="grid-cols-2 sm:grid-cols-4"
          items={options.weights.map((w) => ({ value: w, label: w == null ? "Không giới hạn" : `${fmtInt(w)}%` }))} />
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={v.late_join} onChange={(e) => set("late_join", e.target.checked)} className="size-4 accent-pos" />
            Cho vào muộn (tới hết 1/4 số phiên)
          </label>
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <span className="text-muted">Thành viên tối đa</span>
            <input type="number" inputMode="numeric" min={options.members[0]} max={options.members[1]} value={v.max_members}
              onChange={(e) => set("max_members", Math.round(Number(e.target.value) || 0))} className={cx(inputCls, "w-24 text-right font-mono tabular-nums")} />
          </label>
        </div>
      </Card>

      <Card labelledBy="lf-format-h">
        <Eyebrow id="lf-format-h">4. Thể thức</Eyebrow>
        <fieldset className="m-0 grid gap-2 border-0 p-0 sm:grid-cols-2">
          <legend className="sr-only">Thể thức xếp hạng</legend>
          {(["score", "roi"] as LeagueFormat[]).map((f) => (
            <label key={f} className={cx("flex cursor-pointer flex-col gap-1 rounded-lg border p-3 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-pos",
              v.format === f ? choiceOn : choiceOff)}>
              <span className="flex items-center gap-2 font-semibold text-fg">
                <input type="radio" name="format" checked={v.format === f} onChange={() => set("format", f)} className="size-4 accent-pos" />
                {FORMAT_LABEL[f]}
              </span>
              <span className="text-[13px] text-muted">{FORMAT_HINT[f]}</span>
            </label>
          ))}
        </fieldset>
      </Card>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
        <p role={error ? "alert" : undefined} className={cx("m-0 min-h-5 flex-1 text-[13px] text-neg", !error && "invisible")}>{error ?? "—"}</p>
        {league && <Button variant="ghost" onClick={() => onSaved?.(league)}>Hủy sửa</Button>}
        <Button type="submit" disabled={busy}>{league ? "Lưu luật" : "Tạo giải"}</Button>
      </div>
      {league && <p className="m-0 text-xs text-muted">Đổi luật thì thành viên khác cần đồng ý lại trước phiên đầu.</p>}
    </form>
  );
}
