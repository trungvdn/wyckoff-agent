"use client";

// Studio nhân vật (#86 bước 7b, dựng lại theo mockup 27/12/2026; docs/contests.md#nhân-vật): sân khấu 3D và ba động tác
// bên trái; biệt danh, ba tab Diện mạo, Trang phục, Phụ kiện và thanh lưu bên phải. Chỉ lưu lựa chọn; biệt danh lưu cùng
// nút Lưu nhân vật (mỗi giải đổi một lần, hỏi lại trước khi đổi).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { Check, ChevronRight, Dices, Glasses, Hand, Medal, PartyPopper, Save, Shirt, Trophy, UserRound, X, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { Pose } from "@/components/avatar/buildAvatar";
import { StudioStage } from "@/components/avatar/StudioStage";
import { useThumbs } from "@/components/avatar/useThumbs";
import { FormDialog, formGhost, formPrimary } from "@/components/leagues/leagueFormBits";
import { errMessage } from "@/components/portfolio/OrderTicket";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { saveContestAvatar, setContestNickname } from "@/lib/api";
import {
  ACCS, AVATAR_PALETTE, CLOTH_LABELS, HAIR_LABELS, OUTFITS, SKIN_LABELS, STYLES,
  avatarBody, defaultAvatar, randomAvatar, sameAvatar, type Avatar, type AvatarMedal,
} from "@/lib/avatar";
import { MEDAL_STYLE } from "@/lib/ceremony";
import { CONTESTS_HREF, GAMES_HREF } from "@/lib/market";
import type { ContestProfile } from "@/lib/types";

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos";
const btn = cx("inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border px-3 text-[13px] font-medium transition-colors disabled:cursor-not-allowed", focusRing);
const plainBtn = cx(btn, "border-line-strong bg-raised text-fg hover:border-muted disabled:text-muted disabled:hover:border-line-strong");
const NICK_RE = /^[\p{L}\p{N}_]{3,20}$/u;
/** Nền sáng thì dấu chọn màu tối */
const LIGHT_SWATCHES = new Set<string>([...AVATAR_PALETTE.skin.slice(0, 3), AVATAR_PALETTE.hair[3], ...[0, 4, 5, 6].map((i) => AVATAR_PALETTE.cloth[i])]);

const POSES: [Pose, string, LucideIcon][] = [["wave", "Vẫy tay", Hand], ["clap", "Vỗ tay", PartyPopper], ["cup", "Nâng cúp", Trophy]];
const TABS: [string, LucideIcon][] = [["Diện mạo", UserRound], ["Trang phục", Shirt], ["Phụ kiện", Glasses]];

/** Nhóm tùy chỉnh: tên nhóm bên trái, lựa chọn đang chọn bên phải */
function Group({ label, current, children }: { label: string; current?: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="min-w-0">
      <div className="mb-2 flex items-baseline justify-between gap-3 sm:mb-2.5">
        <span className="text-sm font-medium text-fg">{label}</span>
        {current && <span className="text-[13px] text-muted">{current}</span>}
      </div>
      {children}
    </div>
  );
}

function Swatches({ label, colors, names, value, onChange }: {
  label: string; colors: readonly string[]; names: string[]; value: number; onChange: (i: number) => void;
}) {
  return (
    <Group label={label} current={names[value]}>
      <div className="flex flex-wrap gap-2 sm:gap-3">
        {colors.map((c, i) => {
          const on = value === i;
          return (
            <button key={c} type="button" aria-label={`${label}: ${names[i]}`} aria-pressed={on} title={names[i]} onClick={() => onChange(i)}
              className={cx("grid size-[31px] cursor-pointer place-items-center rounded-full border border-fg/15 transition-shadow hover:shadow-[0_0_0_3px_var(--color-line-strong)] focus-visible:outline-2 focus-visible:outline-offset-[5px] focus-visible:outline-fg sm:size-[34px]",
                on && "shadow-[0_0_0_3px_var(--color-surface),0_0_0_5px_var(--color-pos)] hover:shadow-[0_0_0_3px_var(--color-surface),0_0_0_5px_var(--color-pos)]")}
              style={{ backgroundColor: c }}>
              {on && <Check className={cx("size-[18px]", LIGHT_SWATCHES.has(c) ? "text-crest-field" : "text-crest-shine")} strokeWidth={3} aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </Group>
  );
}

/** Ô chọn có ảnh vẽ từ mô hình 3D. `thumbs` null: đang vẽ; rỗng: máy không có WebGL, chỉ hiện chữ */
function Tiles<T extends string>({ label, options, thumbs, value, cols, onChange }: {
  label: string; options: [T, string][]; thumbs: string[] | null; value: T; cols: string; onChange: (v: T) => void;
}) {
  return (
    <Group label={label} current={options.find(([v]) => v === value)?.[1]}>
      <div className={cx("grid gap-[3px] min-[386px]:gap-[5px] sm:gap-[9px]", cols)}>
        {options.map(([v, text], i) => {
          const on = v === value;
          return (
            <button key={v} type="button" aria-pressed={on} onClick={() => onChange(v)}
              className={cx("relative flex min-h-11 min-w-0 cursor-pointer flex-col items-center justify-center rounded-[9px] border px-0.5 pt-[5px] pb-2 text-[11px] font-medium transition-colors sm:text-[13px]", focusRing,
                on ? "border-pos bg-pos-soft text-pos" : "border-line-strong bg-sunken text-fg-2 hover:border-pos")}>
              {thumbs?.[i]
                // Ảnh vẽ tại chỗ (data URL), không qua next/image
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={thumbs[i]} alt="" className="aspect-square w-full max-w-[85px] object-contain lg:max-w-[100px]" />
                : thumbs === null && <span aria-hidden="true" className="grid aspect-square w-full max-w-[85px] place-items-center lg:max-w-[100px]"><Skeleton className="size-3/5 rounded-full" /></span>}
              <span className="max-w-full truncate max-[385px]:text-[10px] max-[385px]:tracking-tighter">{text}</span>
              {on && <span aria-hidden="true" className="absolute top-0.5 right-0.5 grid size-3 place-items-center rounded-full bg-pos text-on-pos sm:top-1.5 sm:right-[5px] sm:size-[15px]"><Check className="size-2 sm:size-[11px]" strokeWidth={3.5} /></span>}
            </button>
          );
        })}
      </div>
    </Group>
  );
}

/** Hàng nút chữ: chọn huy chương, xem áo dài hay trang phục thường */
function Pills({ label, options, value, onChange }: { label: string; options: [string, string][]; value: string; onChange: (v: string) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}
          className={cx("min-h-9 cursor-pointer rounded-lg border px-3 text-left text-[13px] font-medium transition-colors", focusRing, v === value ? "border-pos bg-pos-soft text-pos" : "border-line-strong bg-surface text-fg-2 hover:border-pos")}>
          {text}
        </button>
      ))}
    </div>
  );
}

const detail = "rounded-lg border border-line bg-sunken p-3.5 text-[13px] leading-relaxed text-fg-2";

/** Toast xác nhận đã lưu: trượt lên ở cạnh dưới, tự ẩn sau 6 giây, có liên kết tới thẻ chia sẻ */
function SavedToast({ text, shareHref, onClose }: { text: string; shareHref: string | null; onClose: () => void }) {
  useEffect(() => {
    const t = setTimeout(onClose, 6000);
    return () => clearTimeout(t);
  }, [text, onClose]);
  return (
    <motion.div role="status" initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 24, opacity: 0 }}
      transition={{ type: "spring", stiffness: 420, damping: 32 }}
      className="fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-md items-center gap-3 rounded-[14px] border border-pos/50 bg-raised py-3 pr-3 pl-4 shadow-2xl sm:bottom-6">
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-pos-soft text-pos"><Check className="size-4.5" strokeWidth={2.5} aria-hidden="true" /></span>
      <p className="m-0 min-w-0 flex-1 text-sm font-medium">{text}</p>
      {shareHref && (
        <Link href={shareHref} className="shrink-0 rounded-lg px-2.5 py-1.5 text-sm font-semibold text-pos hover:bg-pos/10">Xem thẻ chia sẻ ngay</Link>
      )}
      <button type="button" aria-label="Đóng thông báo" onClick={onClose} className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-muted hover:text-fg">
        <X className="size-4" strokeWidth={2} aria-hidden="true" />
      </button>
    </motion.div>
  );
}

export function AvatarEditor({ saved, gown = false, profile, seed, locked = false, medals = [], nicknameLocked = false, shareHref = null }: {
  /** Đang mặc Áo Dài Trao Giải đổi ở Sảnh Gieo Hạt: áo thay trang phục khi ra lễ */
  gown?: boolean;
  saved: Avatar | null; profile: ContestProfile | null; seed: string;
  /** Liên kết tới thẻ chia sẻ ở giải mình đang tham gia (toast sau khi lưu); null thì không có liên kết */
  shareHref?: string | null;
  /** Đã đổi biệt danh trong giải hiện hành: ô biệt danh chỉ xem */
  nicknameLocked?: boolean;
  /** Lễ trao giải đang diễn ra (#86 bước 7c): không lưu được */
  locked?: boolean;
  /** Huy chương mình có, mới nhất trước */
  medals?: AvatarMedal[];
}) {
  const router = useRouter();
  const [base, setBase] = useState<Avatar>(() => saved ?? defaultAvatar(profile?.nickname ?? seed));
  const [a, setA] = useState<Avatar>(base);
  const [stored, setStored] = useState(saved != null);   // đã có trên server; không đợi trang tải lại sau khi lưu
  const [tab, setTab] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const [pose, setPose] = useState<Pose | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [badNick, setBadNick] = useState(false);
  const [asking, setAsking] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [plain, setPlain] = useState(false);       // có áo dài nhưng đang xem trang phục thường
  const [tryMedal, setTryMedal] = useState(false); // chưa có huy chương: đeo thử trên sân khấu, không lưu
  const [nickBase, setNickBase] = useState(profile?.nickname ?? "");
  const [nick, setNick] = useState(nickBase);
  const nickInput = useRef<HTMLInputElement>(null);
  const closeToast = useCallback(() => setToast(null), []);
  const endPose = useCallback(() => setPose(null), []);

  const nickChanged = nick.trim() !== nickBase;
  const looksChanged = !sameAvatar(a, base);
  const avatarChanged = looksChanged || !stored;   // chưa lưu lần nào: nhân vật mặc định chưa có trên server
  const dirty = avatarChanged || nickChanged;
  // Bảng tên đổi ngay khi gõ; chưa gõ gì thì tên công khai hiện tại (bị ẩn thì "Nhà đầu tư #<số>")
  const name = nickChanged && nick.trim() ? nick.trim() : profile?.display ?? "Bạn";
  // Nhân vật trên sân khấu, gồm huy chương đeo thử
  const shown = useMemo<Avatar>(() => (tryMedal ? { ...a, medal_kind: "cup" } : a), [a, tryMedal]);
  const thumbs = useThumbs(tab === 0 ? "style" : tab === 1 ? "outfit" : "acc", a);

  function change(next: Partial<Avatar>) {
    setA((x) => ({ ...x, ...next }));
    if ("outfit" in next || "cloth" in next) setPlain(true);
    setPose(null);
    setError(null);
  }

  /** Lưu biệt danh trước (có thể bị từ chối: trùng, sai luật, đã đổi trong giải), rồi tới ngoại hình */
  async function save() {
    setAsking(false);
    setBusy(true);
    setError(null);
    let nickSaved = false;
    try {
      if (nickChanged) {
        const r = await setContestNickname(nick.trim());
        setNickBase(r.nickname);
        setNick(r.nickname);
        nickSaved = true;
      }
      if (avatarChanged) {
        const r = await saveContestAvatar(avatarBody(a));
        setStored(true);
        setBase(r.avatar);
        setA(r.avatar);
      }
      setTryMedal(false);
      setToast(nickSaved && avatarChanged ? "Đã lưu biệt danh và nhân vật." : nickSaved ? "Đã lưu biệt danh." : "Đã lưu nhân vật.");
      router.refresh();
    } catch (err) {
      setError(errMessage(err, nickChanged && !nickSaved ? "Không lưu được biệt danh." : "Không lưu được nhân vật.").message);
      if (nickSaved) router.refresh();   // biệt danh đã lưu dù ngoại hình lỗi
    } finally {
      setBusy(false);
    }
  }

  function submit() {
    if (nickChanged && !NICK_RE.test(nick.trim())) {
      setBadNick(true);
      nickInput.current?.focus();
      return;
    }
    if (nickChanged && nickBase) setAsking(true);   // đặt lần đầu thì không tính là một lần đổi
    else void save();
  }

  function discard() {
    setA(base);
    setNick(nickBase);
    setTryMedal(false);
    setBadNick(false);
    setPose(null);
    setError(null);
  }

  function onTabKey(e: KeyboardEvent) {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (tab + step + TABS.length) % TABS.length;
    setTab(next);
    tabs.current[next]?.focus();
  }

  return (
    <MotionConfig reducedMotion="user">
    <main className="mx-auto w-full max-w-[640px] text-sm lg:max-w-[1200px]">
      <nav aria-label="Đường dẫn" className="mb-1.5 flex items-center gap-2 text-xs text-muted sm:mb-2.5 sm:text-[13px]">
        <Link href={CONTESTS_HREF} className="font-medium hover:text-pos">Đấu trí bảng điện</Link>
        <ChevronRight className="size-[15px]" strokeWidth={1.8} aria-hidden="true" />
        <span aria-current="page">Nhân vật</span>
      </nav>
      <div className="mb-3 flex items-center justify-between gap-3 sm:mb-5">
        <div className="min-w-0">
          <h1 className="m-0 text-[23px] leading-tight max-[385px]:text-xl font-semibold tracking-tight sm:text-[31px]">Studio nhân vật</h1>
          <p className="m-0 mt-[3px] text-muted max-sm:hidden">Tùy chỉnh diện mạo của bạn trên bảng xếp hạng và sân khấu trao giải.</p>
        </div>
        <button type="button" onClick={() => { const { medal, medal_kind } = a; change({ ...randomAvatar(), medal, medal_kind }); }} className={cx(plainBtn, "shrink-0 sm:px-[15px] sm:text-sm")}>
          <Dices className="size-[18px] max-[385px]:hidden" strokeWidth={1.8} aria-hidden="true" />Ngẫu nhiên
        </button>
      </div>

      <div className="grid gap-3 sm:gap-3.5 lg:grid-cols-2 xl:gap-5">
        <section aria-label="Sân khấu" className="flex min-w-0 flex-col overflow-hidden rounded-[14px] border border-line bg-surface">
          <StudioStage avatar={shown} name={name} pose={pose} gown={gown && !plain} onPoseEnd={endPose} />
          <div className="border-t border-line p-2.5 sm:p-3.5 xl:px-5 xl:pt-[17px] xl:pb-5">
            <p id="studio-pose-h" className="m-0 mb-2.5 text-[13px] text-muted max-lg:sr-only">Thử động tác</p>
            <div role="group" aria-labelledby="studio-pose-h" className="grid grid-cols-3 gap-[5px] sm:gap-[9px]">
              {POSES.map(([k, text, Icon]) => (
                <button key={k} type="button" aria-pressed={pose === k} onClick={() => setPose(pose === k ? null : k)}
                  className={cx(btn, "px-1 whitespace-nowrap max-sm:gap-1.5 max-sm:text-xs max-[385px]:gap-1 xl:text-sm", pose === k ? "border-medal-gold/60 bg-medal-gold/12 text-medal-gold-fg" : "border-line-strong bg-raised text-fg hover:border-muted")}>
                  <Icon className="size-[18px]" strokeWidth={1.8} aria-hidden="true" />{text}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section aria-label="Tùy chỉnh" className="flex min-w-0 flex-col overflow-hidden rounded-[14px] border border-line bg-surface">
          <div className="p-3.5 sm:p-[17px] xl:px-6 xl:py-5">
            <label htmlFor="avatar-nickname" className="mb-2 block font-medium">Biệt danh giải đấu</label>
            <div className={cx("flex items-center rounded-[7px] border bg-sunken pr-[13px] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-pos", badNick ? "border-neg" : "border-field-line")}>
              <input ref={nickInput} id="avatar-nickname" value={nick} maxLength={20} autoComplete="off" spellCheck={false} placeholder="Ví dụ: Lua_mua"
                disabled={nicknameLocked} aria-invalid={badNick} aria-describedby="avatar-nickname-hint"
                onChange={(e) => { setNick(e.target.value); setBadNick(false); setError(null); }}
                className="h-[42px] w-full min-w-0 border-0 bg-transparent px-[13px] text-[15px] text-fg outline-none placeholder:text-muted disabled:cursor-not-allowed disabled:text-muted" />
              <span className="shrink-0 text-[13px] text-muted tabular-nums">{nick.length}/20</span>
            </div>
            <p id="avatar-nickname-hint" className={cx("m-0 mt-1.5 text-xs", badNick ? "text-neg" : "text-muted")}>
              {badNick ? "Dùng 3 – 20 ký tự gồm chữ, số hoặc dấu gạch dưới."
                : nicknameLocked ? "Bạn đã đổi biệt danh. Có thể đổi lại ở giải tiếp theo."
                : profile?.hidden ? `Biệt danh đang bị ẩn, bảng tên hiện ${profile.display}. Mỗi giải được đổi biệt danh một lần.`
                : "Mỗi giải được đổi biệt danh một lần."}
            </p>
          </div>

          <div role="tablist" aria-label="Phần tùy chỉnh" onKeyDown={onTabKey} className="flex justify-between gap-2 border-b border-line-strong px-3.5 sm:justify-start sm:gap-[25px] sm:px-[17px] xl:px-6">
            {TABS.map(([text, Icon], i) => (
              <button key={text} ref={(el) => { tabs.current[i] = el; }} type="button" role="tab" id={`studio-tab-${i}`} aria-selected={tab === i} aria-controls="studio-panel" tabIndex={tab === i ? 0 : -1} onClick={() => setTab(i)}
                className={cx("-mb-px flex min-h-11 cursor-pointer items-center gap-1 border-b-2 text-xs font-medium whitespace-nowrap transition-colors hover:text-pos sm:gap-[9px] sm:text-sm", focusRing, tab === i ? "border-pos text-pos" : "border-transparent text-muted")}>
                <Icon className="size-3.5 max-[385px]:hidden sm:size-[17px]" strokeWidth={1.8} aria-hidden="true" />{text}
              </button>
            ))}
          </div>

          <div role="tabpanel" id="studio-panel" aria-labelledby={`studio-tab-${tab}`} className="flex flex-1 flex-col gap-[17px] p-3.5 sm:gap-[21px] sm:p-[17px] lg:min-h-[345px] xl:px-6 xl:py-[21px]">
            {tab === 0 && <>
              <Swatches label="Màu da" colors={AVATAR_PALETTE.skin} names={SKIN_LABELS} value={a.skin} onChange={(skin) => change({ skin })} />
              <Tiles label="Kiểu tóc" cols="grid-cols-5" options={STYLES} thumbs={thumbs} value={a.style} onChange={(style) => change({ style })} />
              <Swatches label="Màu tóc" colors={AVATAR_PALETTE.hair} names={HAIR_LABELS} value={a.hair} onChange={(hair) => change({ hair })} />
            </>}
            {tab === 1 && <>
              {gown && (
                <div className={cx(detail, "grid gap-2.5")}>
                  <Pills label="Đang xem" value={plain ? "plain" : "gown"} options={[["gown", "Áo Dài Trao Giải"], ["plain", "Trang phục thường"]]} onChange={(v) => { setPlain(v === "plain"); setPose(null); }} />
                  <p className="m-0">Ra lễ, nhân vật mặc Áo Dài Trao Giải. Muốn mặc trang phục thường thì cởi áo trong <Link href={`${GAMES_HREF}?muc=tui-do`} className="font-medium text-pos hover:underline">Túi đồ</Link>.</p>
                </div>
              )}
              <Tiles label="Trang phục" cols="grid-cols-4" options={OUTFITS} thumbs={thumbs} value={a.outfit} onChange={(outfit) => change({ outfit })} />
              <Swatches label="Màu trang phục" colors={AVATAR_PALETTE.cloth} names={CLOTH_LABELS} value={a.cloth} onChange={(cloth) => change({ cloth })} />
              {!gown && <p className={cx(detail, "m-0 flex items-center gap-[9px]")}><Shirt className="size-[18px] shrink-0 text-pos" strokeWidth={1.8} aria-hidden="true" />Màu đã chọn được áp dụng cho trang phục đang mặc.</p>}
            </>}
            {tab === 2 && <>
              <Tiles label="Phụ kiện" cols="grid-cols-5" options={ACCS} thumbs={thumbs} value={a.acc} onChange={(acc) => change({ acc })} />
              <div className={detail}>
                <p className="m-0 flex items-center gap-[9px] font-semibold"><Medal className="size-[18px] text-pos" strokeWidth={1.8} aria-hidden="true" />Huy chương</p>
                {medals.length > 0 ? <>
                  <p className="m-0 mt-1.5 mb-3 text-xs text-muted">Chọn huy chương đeo trên ngực.</p>
                  <Pills label="Huy chương đeo trên ngực" value={a.medal ?? ""}
                    options={[["", "Không đeo"], ...medals.map((m): [string, string] => [m.code, `${MEDAL_STYLE[m.kind].label} · ${m.contest}`])]}
                    onChange={(v) => { const m = medals.find((x) => x.code === v); change({ medal: m?.code ?? null, medal_kind: m?.kind }); }} />
                </> : <>
                  <p className="m-0 mt-1.5 text-xs text-muted">Huy chương được mở khóa khi bạn nhận giải. Thử đeo huy chương mẫu trên sân khấu.</p>
                  <label className="mt-2 flex min-h-8 w-fit cursor-pointer items-center gap-[9px]">
                    <input type="checkbox" checked={tryMedal} onChange={(e) => { setTryMedal(e.target.checked); setPose(null); }} className="size-4 accent-pos" />Xem thử huy chương vàng
                  </label>
                </>}
              </div>
            </>}
          </div>

          <div className="border-t border-line p-3 sm:p-[15px] xl:px-[22px] xl:py-[17px]">
            {locked && <p role="note" className="m-0 mb-2.5 text-[13px] text-event">Lễ trao giải đang diễn ra: lưu nhân vật được sau khi lễ kết thúc.</p>}
            {error && <p role="alert" className="m-0 mb-2.5 text-[13px] text-neg">{error}</p>}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p aria-live="polite" className="m-0 flex items-center gap-1.5 text-xs text-muted">
                <span aria-hidden="true" className={cx("size-[7px] shrink-0 rounded-full", dirty ? "bg-medal-gold" : "bg-pos")} />
                {looksChanged || nickChanged ? "Chưa lưu thay đổi" : dirty ? "Chưa lưu nhân vật" : "Đã lưu"}
              </p>
              <div className="ml-auto flex gap-[7px]">
                <button type="button" disabled={busy || !(looksChanged || nickChanged || tryMedal)} onClick={discard} className={plainBtn}>Bỏ thay đổi</button>
                <button type="button" disabled={busy || !dirty || locked} onClick={submit}
                  className={cx(btn, "border-pos bg-pos font-semibold text-on-pos hover:bg-pos-hover disabled:border-line-strong disabled:bg-raised disabled:text-muted")}>
                  <Save className="size-[18px] max-[385px]:hidden" strokeWidth={1.8} aria-hidden="true" />{busy ? "Đang lưu…" : "Lưu nhân vật"}
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
      <p className="m-0 py-[18px] text-right text-xs"><Link href={CONTESTS_HREF} className="font-medium text-muted hover:text-pos">Về giải tháng</Link></p>

      {asking && (
        <FormDialog title="Đổi biệt danh giải đấu?" onClose={() => setAsking(false)} foot={<>
          <button type="button" onClick={() => setAsking(false)} className={formGhost}>Hủy</button>
          <button type="button" onClick={() => void save()} className={formPrimary}>Xác nhận lưu</button>
        </>}>
          <p className="m-0 text-fg-2">Đổi từ <b className="font-semibold text-fg">{nickBase}</b> sang <b className="font-semibold text-fg">{nick.trim()}</b>. Mỗi giải chỉ đổi được một lần, muốn đổi nữa phải chờ giải tiếp theo.</p>
        </FormDialog>
      )}
      <AnimatePresence>
        {toast && <SavedToast key={toast} text={toast} shareHref={shareHref} onClose={closeToast} />}
      </AnimatePresence>
    </main>
    </MotionConfig>
  );
}
