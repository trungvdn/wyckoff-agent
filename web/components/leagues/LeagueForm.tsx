"use client";

// Form tạo giải nhóm và sửa giải trước phiên đầu (#102, docs/private-league.md#trang-tạo-giải), theo mockup
// `tao-giai-nhom.html`: Thông tin giải, Lịch thi đấu, Luật chơi bên trái; thẻ mời xem trước bên phải đổi theo từng lựa chọn.
// Tạo giải qua hộp xác nhận rồi hiện mã mời. Lựa chọn, ngày kết thúc, hạn vào muộn lấy từ API; server kiểm tra lại.
import { ArrowRight, CalendarDays, Eye, FlagTriangleRight, LockKeyhole, MessageSquarePlus, Pencil, Shield, SlidersHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { monthPanel } from "@/components/contests/contestUi";
import { Crest } from "@/components/contests/month/Crest";
import { errMessage } from "@/components/portfolio/orderFormBits";
import { cx } from "@/components/ui/Card";
import { createLeague, setContestNickname, updateLeague } from "@/lib/api";
import { fmtDate, fmtInt, fmtVnd, fmtWeekdayDate } from "@/lib/format";
import { leagueHref } from "@/lib/market";
import type { LeagueDetail, LeagueInput, LeagueOptions } from "@/lib/types";
import { Choices, FormDialog, capitalText, formField, formGhost, formLabel, formPrimary } from "./leagueFormBits";
import { LeagueRulesDialog } from "./LeagueRulesDialog";
import { LeagueTicket } from "./LeagueTicket";
import { CREST_ORDER, CopyIcon, DURATION_LABEL, FORMAT_LABEL, LEAGUE_CRESTS, useCopy } from "./leagueUi";

const chunk = "p-[13px] min-[361px]:p-4 sm:px-[26px] sm:py-[23px]";
const head = "m-0 flex items-center gap-2.5 text-base font-semibold tracking-tight sm:text-lg [&>svg]:size-5 [&>svg]:text-pos";
const textBtn = "inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-pos";
const inIcon = "pointer-events-none absolute top-[14px] left-[13px] size-[18px] text-muted";

/** Lỗi ngay dưới ô nhập */
function FieldError({ id, text }: { id: string; text?: string }) {
  return text ? <p id={id} role="alert" className="m-0 mt-1.5 text-[13px] text-neg">{text}</p> : null;
}

type FormError = { field?: "name" | "nick"; text: string };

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
    crest: base?.crest ?? CREST_ORDER[0],
    duration: base?.duration ?? "month",
    start: league?.start_day ?? startDays[0] ?? null,
    capital: base?.capital ?? options.capitals[0],
    format: base?.format ?? "score",
    max_weight_pct: base ? base.max_weight_pct : 30,
    late_join: base?.late_join ?? true,
    max_members: base?.max_members ?? options.members[1],
  });
  const [nick, setNick] = useState("");
  const [note, setNote] = useState(Boolean(base?.description));
  const [dialog, setDialog] = useState<"rules" | "confirm" | null>(null);
  const [made, setMade] = useState<LeagueDetail | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<FormError | null>(null);
  const { copied, copy } = useCopy<"code">();
  const nameRef = useRef<HTMLInputElement>(null), nickRef = useRef<HTMLInputElement>(null);
  const set = <K extends keyof LeagueInput>(k: K, x: LeagueInput[K]) => { setV((s) => ({ ...s, [k]: x })); setError(null); };
  const askNick = !league && !nickname;
  const blocked = league ? null : options.blocked;

  async function save() {
    setBusy(true);
    setError(null);
    let nickStep = askNick;
    try {
      if (askNick) await setContestNickname(nick.trim());
      nickStep = false;
      const body = { ...v, name: v.name.trim(), description: v.description?.trim() || null, ...(from ? { rematch: from.code } : {}) };
      if (league) onSaved?.(await updateLeague(league.code, body));
      else { setMade(await createLeague(body)); setDialog(null); }
    } catch (err) {
      setError({ field: nickStep ? "nick" : undefined, text: errMessage(err, league ? "Không lưu được luật giải. Thử lại." : "Không tạo được giải. Thử lại.").message });
      if (nickStep) { setDialog(null); requestAnimationFrame(() => nickRef.current?.focus()); }
    }
    setBusy(false);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (v.name.trim().length < options.name_len[0]) {
      setError({ field: "name", text: `Nhập tên giải từ ${options.name_len[0]} đến ${options.name_len[1]} ký tự.` });
      nameRef.current?.focus();
    } else if (askNick && !nick.trim()) {
      setError({ field: "nick", text: "Đặt biệt danh để bạn bè nhận ra bạn." });
      nickRef.current?.focus();
    } else if (league) void save();
    else { setError(null); setDialog("confirm"); }
  }

  const kept = league && v.start === league.start_day && v.duration === league.duration;   // giữ lịch cũ dù ngày đó không còn trong danh sách chọn
  const plan = v.start ? options.schedule[v.start]?.[v.duration] : undefined;
  const end = plan?.end ?? (kept ? league.end_day : null), late = plan?.late ?? null;
  const sessions = `${fmtInt(options.durations.find((d) => d.value === v.duration)?.sessions)} phiên`;
  const rules = [FORMAT_LABEL[v.format], capitalText(v.capital), v.max_weight_pct == null ? "Không giới hạn" : `${fmtInt(v.max_weight_pct)}%/mã`,
    `${fmtInt(v.max_members)} người`, v.late_join ? "Cho vào muộn" : "Không vào muộn"];
  const nameError = error?.field === "name" ? error.text : undefined, nickError = error?.field === "nick" ? error.text : undefined;
  const crest = LEAGUE_CRESTS[v.crest ?? CREST_ORDER[0]];
  const formError = error && !error.field ? <p role="alert" className="m-0 mt-3 text-[13px] text-neg">{error.text}</p> : null;

  return (
    <>
      {from && (
        <p role="note" className="m-0 rounded-xl border border-line bg-sunken px-4 py-3 text-sm text-fg-2 tabular-nums">
          Giải mới cho nhóm <span className="font-semibold text-fg">{from.name}</span>: luật điền sẵn như giải cũ. Tạo xong, {fmtInt(Math.max(0, from.members - 1))} thành viên còn lại nhận thông báo kèm link mời; mỗi người tự vào và đồng ý luật.
        </p>
      )}
      {blocked && <p role="status" className="m-0 rounded-xl border border-notice-warn/50 bg-notice-warn/10 px-4 py-3 text-sm text-fg tabular-nums">{blocked}</p>}
      <form onSubmit={submit} noValidate className="grid w-full items-start gap-4 max-[860px]:mx-auto max-[860px]:max-w-[650px] min-[861px]:grid-cols-[minmax(0,1.54fr)_minmax(360px,1fr)] min-[1061px]:gap-[26px]">
        <div className={cx(monthPanel, "min-w-0 divide-y divide-line")}>
          <section aria-labelledby="lf-info" className={chunk}>
            <h2 id="lf-info" className={head}><Shield strokeWidth={1.8} aria-hidden="true" />Thông tin giải</h2>
            <div className="mt-[18px]">
              <div className="flex items-baseline justify-between gap-3">
                <label htmlFor="lf-name" className={formLabel}>Tên giải</label>
                <span id="lf-name-h" className="text-xs text-muted tabular-nums">{fmtInt(options.name_len[0])} – {fmtInt(options.name_len[1])} ký tự</span>
              </div>
              <div className="relative">
                <input ref={nameRef} id="lf-name" value={v.name} onChange={(e) => set("name", e.target.value)} maxLength={options.name_len[1]} autoComplete="off" placeholder="Ví dụ: Hội cà phê sáng"
                  aria-invalid={Boolean(nameError)} aria-describedby={nameError ? "lf-name-e" : "lf-name-h"} className={cx(formField, "pr-[72px] text-base", nameError ? "border-neg" : "border-line-strong")} />
                <span aria-hidden="true" className="absolute top-3.5 right-3.5 text-xs text-muted tabular-nums">{fmtInt(v.name.length)}/{fmtInt(options.name_len[1])}</span>
              </div>
              <FieldError id="lf-name-e" text={nameError} />
            </div>
            {askNick && (
              <div className="mt-[18px]">
                <label htmlFor="lf-nick" className={formLabel}>Biệt danh của bạn</label>
                <input ref={nickRef} id="lf-nick" value={nick} onChange={(e) => { setNick(e.target.value); setError(null); }} maxLength={20} autoComplete="off" placeholder="Lua_mua"
                  aria-invalid={Boolean(nickError)} aria-describedby={nickError ? "lf-nick-e lf-nick-h" : "lf-nick-h"} className={cx(formField, "text-base", nickError ? "border-neg" : "border-line-strong")} />
                <FieldError id="lf-nick-e" text={nickError} />
                <p id="lf-nick-h" className="m-0 mt-1.5 text-xs text-muted">Hiện trên bảng xếp hạng. Dài 3 – 20 ký tự: chữ, số, dấu gạch dưới.</p>
              </div>
            )}
            <div className="mt-[18px]">
              <p id="lf-crest" className={cx(formLabel, "m-0")}>Huy hiệu nhóm</p>
              <div role="group" aria-labelledby="lf-crest" className="grid grid-cols-8 gap-[5px] sm:flex sm:gap-2.5">
                {CREST_ORDER.map((i) => (
                  <button key={i} type="button" aria-label={LEAGUE_CRESTS[i].name} aria-pressed={v.crest === i} onClick={() => set("crest", i)}
                    className={cx("grid aspect-[.9] cursor-pointer place-items-center rounded-md border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos sm:aspect-square sm:w-[49px] sm:rounded-[9px]",
                      v.crest === i ? "border-pos bg-pos-soft" : "border-line-strong bg-sunken hover:border-muted")}>
                    <Crest emblem={LEAGUE_CRESTS[i].emblem} tone={LEAGUE_CRESTS[i].tone} className="h-auto w-[90%] sm:h-9 sm:w-[34px]" />
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section aria-labelledby="lf-time" className={chunk}>
            <h2 id="lf-time" className={cx(head, "mb-[18px]")}><CalendarDays strokeWidth={1.8} aria-hidden="true" />Lịch thi đấu</h2>
            <Choices name="duration" label="Thời lượng" cols="grid-cols-3" value={v.duration} onChange={(x) => set("duration", x)}
              items={options.durations.map((d) => ({ value: d.value, label: DURATION_LABEL[d.value], sub: `${fmtInt(d.sessions)} phiên` }))} />
            <div className="mt-[18px] grid gap-2 sm:grid-cols-2 sm:gap-[15px]">
              <div className="min-w-0">
                <label htmlFor="lf-start" className={formLabel}>Khai mạc</label>
                <div className="relative">
                  <CalendarDays className={inIcon} strokeWidth={1.8} aria-hidden="true" />
                  <select id="lf-start" value={v.start ?? ""} onChange={(e) => set("start", e.target.value)} className={cx(formField, "cursor-pointer border-line-strong pl-[41px] tabular-nums sm:max-[1060px]:pr-1 sm:max-[1060px]:pl-9 sm:max-[1060px]:text-[13px]")}>
                    {startDays.map((d) => <option key={d} value={d}>{fmtWeekdayDate(d)}</option>)}
                  </select>
                </div>
              </div>
              <div className="min-w-0 max-sm:flex max-sm:items-center max-sm:gap-1.5">
                <p className={cx(formLabel, "mt-0 max-sm:mb-0 max-sm:text-[13px] max-sm:text-muted")}>Kết thúc</p>
                <div className="relative">
                  <FlagTriangleRight className={cx(inIcon, "max-sm:hidden")} strokeWidth={1.8} aria-hidden="true" />
                  <p aria-live="polite" className="m-0 flex items-center gap-2 text-[13px] text-fg-2 tabular-nums sm:h-[46px] sm:rounded-lg sm:border sm:border-line sm:bg-raised sm:pr-3 sm:pl-[41px] sm:text-sm">
                    <span data-testid="lf-end">{end ? fmtDate(end) : "Chọn ngày khai mạc"}</span><span className="ml-auto text-[13px] text-muted max-[1060px]:hidden">Tự động</span>
                  </p>
                </div>
              </div>
            </div>
            {v.duration === "week" && <p className="m-0 mt-2 text-[13px] text-event tabular-nums">Với T+2, cổ phiếu mua phiên đầu có thể bán từ 13:00 phiên thứ 3.</p>}
          </section>

          <section aria-labelledby="lf-rules" className={chunk}>
            <div className="flex items-center justify-between gap-3">
              <h2 id="lf-rules" className={head}><SlidersHorizontal strokeWidth={1.8} aria-hidden="true" />Luật chơi</h2>
              <button type="button" aria-haspopup="dialog" onClick={() => setDialog("rules")} className={cx(textBtn, "-my-2.5 font-semibold text-pos hover:text-pos-hover")}><Pencil className="size-4" strokeWidth={1.8} aria-hidden="true" />Chỉnh sửa</button>
            </div>
            <ul aria-label="Luật đang chọn" className="m-0 mt-[13px] flex list-none flex-wrap gap-[7px] p-0 text-xs text-fg-2 tabular-nums sm:text-[13px]">
              {rules.map((r) => <li key={r} className="rounded-[5px] bg-raised px-[9px] py-[5px]">{r}</li>)}
            </ul>
            {note ? (
              <div className="mt-[15px]">
                <div className="flex items-baseline justify-between gap-3">
                  <label htmlFor="lf-desc" className={formLabel}>Lời nhắn cho bạn bè</label>
                  <span aria-hidden="true" className="text-xs text-muted tabular-nums">{fmtInt((v.description ?? "").length)}/{fmtInt(options.description_max)}</span>
                </div>
                <textarea id="lf-desc" value={v.description ?? ""} onChange={(e) => set("description", e.target.value)} maxLength={options.description_max} placeholder="Hẹn gặp cả nhóm ở phiên đầu tiên!"
                  className={cx(formField, "h-20! resize-y border-line-strong py-2.5 max-sm:text-base")} />
              </div>
            ) : (
              <button type="button" onClick={() => { setNote(true); requestAnimationFrame(() => document.getElementById("lf-desc")?.focus()); }} className={cx(textBtn, "mt-1.5 -mb-2.5 text-fg-2 hover:text-pos")}>
                <MessageSquarePlus className="size-[15px]" strokeWidth={1.8} aria-hidden="true" />Thêm lời nhắn cho bạn bè
              </button>
            )}
          </section>
        </div>

        <aside id="the-moi" aria-label="Xem trước thẻ mời" className={cx(monthPanel, "min-w-0 scroll-mt-20 p-[13px] min-[361px]:p-4 min-[861px]:sticky min-[861px]:top-4 xl:top-[120px] min-[1061px]:p-5")}>
          <div className="mb-4 flex items-center justify-between gap-3 text-[13px]">
            <span className="flex items-center gap-2 font-medium text-fg-2"><Eye className="size-4 text-muted" strokeWidth={1.8} aria-hidden="true" />Xem trước thẻ mời</span>
            <span className="flex items-center gap-2 text-muted"><LockKeyhole className="size-4" strokeWidth={1.8} aria-hidden="true" />Riêng tư</span>
          </div>
          <LeagueTicket t={{
            name: v.name.trim() || "Hội cà phê sáng", crest: v.crest ?? CREST_ORDER[0], format: FORMAT_LABEL[v.format], owner: league?.owner ?? nickname ?? nick.trim(), note: v.description?.trim() ?? "",
            start: v.start ? fmtDate(v.start) : "—", end: end ? fmtDate(end) : "—", sessions,
            members: `Tối đa ${fmtInt(v.max_members)} người`, capital: fmtVnd(v.capital), weight: v.max_weight_pct == null ? "Không giới hạn" : `${fmtInt(v.max_weight_pct)}%`,
            late: !v.late_join ? "Trước khai mạc" : late ? `Hết ${fmtDate(late)}` : "Hết 1/4 số phiên",
          }} />
          {!dialog && formError}
          <div className="mt-[18px] flex gap-2">
            {league && <button type="button" className={cx(formGhost, "min-h-12 flex-none")} onClick={() => onSaved?.(league)}>Hủy sửa</button>}
            <button type="submit" disabled={busy || Boolean(blocked)} className={cx(formPrimary, "min-h-12 min-w-0 flex-1 text-sm min-[361px]:text-[15px]")}>
              {league ? (busy ? "Đang lưu…" : "Lưu luật") : <>Tạo giải và lấy mã mời<ArrowRight className="size-[18px]" strokeWidth={1.8} aria-hidden="true" /></>}
            </button>
          </div>
          <p className="m-0 mt-3 text-center text-[11px] text-muted sm:text-xs">{league ? "Đổi luật thì thành viên khác cần đồng ý lại trước phiên đầu." : "Có thể sửa luật trước phiên đầu. Giải không có thưởng."}</p>
        </aside>
      </form>

      {dialog === "rules" && <LeagueRulesDialog value={v} options={options} late={late} onClose={() => setDialog(null)} onApply={(r) => { setV((s) => ({ ...s, ...r })); setError(null); setDialog(null); }} />}
      {dialog === "confirm" && (
        <FormDialog title="Xác nhận tạo giải nhóm" locked={busy} onClose={() => { setDialog(null); setError(null); }} foot={<>
          <button type="button" disabled={busy} className={formGhost} onClick={() => { setDialog(null); setError(null); }}>Chỉnh sửa</button>
          <button type="button" disabled={busy} className={formPrimary} onClick={save}>{busy ? "Đang tạo giải…" : "Xác nhận tạo giải"}</button>
        </>}>
          <p className="m-0 flex items-center gap-2.5 text-lg font-semibold tracking-tight"><Crest emblem={crest.emblem} tone={crest.tone} className="h-[46px] w-[42px]" /><span className="min-w-0 wrap-anywhere">{v.name.trim()}</span></p>
          <p className="m-0 mt-2.5 text-[13px] text-muted tabular-nums">{v.start && fmtDate(v.start)} – {end && fmtDate(end)} · {sessions}</p>
          <p className="m-0 mt-2.5 text-[13px] text-muted tabular-nums">{rules.join(" · ")}</p>
          {formError}
        </FormDialog>
      )}
      {made && (
        <FormDialog title="Thẻ mời của nhóm" onClose={() => router.push(leagueHref(made.code))} foot={<>
          <button type="button" className={formGhost} onClick={() => router.push(leagueHref(made.code))}>Vào sảnh chờ</button>
          <button type="button" className={formPrimary} onClick={() => copy("code", made.invite_code ?? "")}>{copied ? "Đã sao chép" : "Sao chép mã"}<CopyIcon done={Boolean(copied)} /></button>
        </>}>
          <p className="m-0 text-lg font-semibold tracking-tight wrap-anywhere">{made.name}</p>
          <p className="m-0 mt-2.5 text-[13px] text-muted">Mã mời</p>
          <p className="m-0 my-3.5 rounded-lg bg-pos-soft px-2.5 py-[18px] text-center text-[22px] font-semibold tracking-[3px] text-pos tabular-nums sm:text-[26px]">{made.invite_code}</p>
          <p className="m-0 text-[13px] text-muted">Bạn bè nhập mã ở Thử thách, mục Giải nhóm để vào giải.</p>
        </FormDialog>
      )}
    </>
  );
}
