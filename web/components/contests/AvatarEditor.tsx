"use client";

// Trang tạo nhân vật (#86 bước 7b, docs/contests.md#nhân-vật): xem trước 3D, chọn màu da, kiểu và màu tóc, trang phục,
// màu trang phục, phụ kiện, huy chương đã nhận (docs/contests.md#huy-chương), thử động tác. Chỉ lưu lựa chọn; bảng tên
// là biệt danh giải đấu, sửa ngay ở đầu cột tùy chỉnh và lưu cùng nút Lưu nhân vật (mỗi giải đổi một lần).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { Check, Dices, Hand, PartyPopper, Save, Trophy, X, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { AvatarStage } from "@/components/avatar/AvatarStage";
import type { Pose } from "@/components/avatar/buildAvatar";
import { errMessage } from "@/components/portfolio/OrderTicket";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { saveContestAvatar, setContestNickname } from "@/lib/api";
import {
  ACCS, AVATAR_PALETTE, CLOTH_LABELS, GOWN_ACCENT, HAIR_LABELS, OUTFITS, SKIN_LABELS, STYLES,
  avatarBody, defaultAvatar, randomAvatar, sameAvatar, type Avatar, type AvatarMedal,
} from "@/lib/avatar";
import { MEDAL_STYLE } from "@/lib/ceremony";
import { CONTESTS_HREF, GAMES_HREF } from "@/lib/market";
import type { ContestProfile } from "@/lib/types";

/** Nhóm tùy chỉnh: tên nhóm bên trái, lựa chọn đang chọn bên phải, lựa chọn bên dưới */
function Group({ label, current, children }: { label: string; current?: string; children: React.ReactNode }) {
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-2.5 border-0 p-0">
      <legend className="mb-2.5 flex w-full items-baseline justify-between gap-2 p-0 text-sm font-semibold text-fg">
        {label}
        {current && <span className="text-xs font-normal text-muted">{current}</span>}
      </legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}

function Swatches({ label, colors, names, value, onChange }: {
  label: string; colors: readonly string[]; names: string[]; value: number; onChange: (i: number) => void;
}) {
  return (
    <Group label={label} current={names[value]}>
      {colors.map((c, i) => {
        const on = value === i;
        return (
          <button key={c} type="button" aria-label={`${label}: ${names[i]}`} aria-pressed={on} title={names[i]} onClick={() => onChange(i)}
            className={cx("relative grid size-10 place-items-center rounded-full border-2 transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos motion-safe:active:scale-90",
              on ? "scale-105 border-fg shadow-[0_0_0_3px_var(--color-pos)]" : "border-fg/15 hover:border-fg/40")}
            style={{ backgroundColor: c }}>
            {on && <Check className="size-4 text-white drop-shadow-[0_1px_2px_rgb(0_0_0/0.7)]" strokeWidth={3} aria-hidden="true" />}
          </button>
        );
      })}
    </Group>
  );
}

function Choices<T extends string>({ label, options, value, onChange }: {
  label: string; options: [T, string][]; value: T; onChange: (v: T) => void;
}) {
  return (
    <Group label={label}>
      {options.map(([v, text]) => {
        const on = value === v;
        return (
          <button key={v} type="button" aria-pressed={on} onClick={() => onChange(v)}
            className={cx("inline-flex h-10 items-center gap-1.5 rounded-xl border px-3.5 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos",
              on ? "border-pos bg-pos/15 text-fg shadow-[0_0_16px_-6px_var(--color-pos)]" : "border-fg/10 bg-game-elev-2 text-fg-2 hover:border-fg/30 hover:text-fg")}>
            {on && <Check className="size-3.5 text-pos" strokeWidth={3} aria-hidden="true" />}
            {text}
          </button>
        );
      })}
    </Group>
  );
}

/** Ba động tác thử dạng phím điều khiển studio: phím nổi có đáy, nhấn thì lún xuống; phím đang diễn sáng viền trong 3 giây */
const POSES: [Pose, string, LucideIcon][] = [["wave", "Vẫy tay", Hand], ["clap", "Vỗ tay", PartyPopper], ["cup", "Nâng cúp", Trophy]];

function PoseKeys({ active, onPose }: { active: Pose | null; onPose: (p: Pose) => void }) {
  return (
    <div role="group" aria-label="Thử động tác" className="grid grid-cols-3 gap-2 sm:gap-3">
      {POSES.map(([k, t, Icon]) => {
        const on = active === k;
        return (
          <button key={k} type="button" aria-pressed={on} onClick={() => onPose(k)}
            className={cx("group flex h-16 flex-col items-center justify-center gap-1 rounded-xl border bg-game-elev-3 text-[13px] font-semibold transition-all duration-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos",
              "shadow-[0_4px_0_0_var(--color-game-shadow),inset_0_1px_0_var(--color-game-rim-hi)] active:translate-y-[3px] active:shadow-[0_1px_0_0_var(--color-game-shadow)]",
              on ? "border-medal-gold/70 text-medal-gold-fg" : "border-fg/10 text-fg-2 hover:text-fg")}>
            <Icon className={cx("size-5 transition-transform", on ? "text-medal-gold motion-safe:animate-game-boing" : "text-muted group-hover:text-fg")} strokeWidth={1.75} aria-hidden="true" />
            {t}
          </button>
        );
      })}
    </div>
  );
}

/** Toast xác nhận đã lưu: trượt lên ở cạnh dưới, tự ẩn sau 6 giây, có liên kết tới thẻ chia sẻ */
function SavedToast({ text, shareHref, onClose }: { text: string; shareHref: string | null; onClose: () => void }) {
  useEffect(() => {
    const t = setTimeout(onClose, 6000);
    return () => clearTimeout(t);
  }, [text, onClose]);
  return (
    <motion.div role="status" initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 24, opacity: 0 }}
      transition={{ type: "spring", stiffness: 420, damping: 32 }}
      className="fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-pos/50 bg-game-elev-2 py-3 pr-3 pl-4 shadow-[0_20px_50px_-20px_var(--color-game-shadow)] sm:bottom-6">
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-pos/15 text-pos"><Check className="size-4.5" strokeWidth={2.5} aria-hidden="true" /></span>
      <p className="m-0 min-w-0 flex-1 text-sm font-medium">{text}</p>
      {shareHref && (
        <Link href={shareHref} className="shrink-0 rounded-lg px-2.5 py-1.5 text-sm font-semibold text-pos hover:bg-pos/10">Xem thẻ chia sẻ ngay</Link>
      )}
      <button type="button" aria-label="Đóng thông báo" onClick={onClose} className="grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-raised hover:text-fg">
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
  const initial = saved ?? defaultAvatar(profile?.nickname ?? seed);
  const [base, setBase] = useState<Avatar>(initial);
  const [a, setA] = useState<Avatar>(initial);
  const [pose, setPose] = useState<{ kind: Pose; at: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(saved ? null : "Đây là nhân vật mặc định. Chỉnh rồi bấm Lưu để dùng ở lễ trao giải.");
  const [toast, setToast] = useState<string | null>(null);
  const [plain, setPlain] = useState(false);   // có áo dài nhưng đang xem trang phục thường
  const [dice, setDice] = useState(0);
  const [posing, setPosing] = useState<Pose | null>(null);
  const closeToast = useCallback(() => setToast(null), []);
  const [nickBase, setNickBase] = useState(profile?.nickname ?? "");
  const [nick, setNick] = useState(nickBase);
  const nickChanged = nick.trim() !== nickBase;
  const avatarChanged = !sameAvatar(a, base) || saved == null;   // chưa lưu lần nào: nhân vật mặc định chưa có trên server
  const dirty = avatarChanged || nickChanged;
  // Bảng tên đổi ngay khi gõ; chưa gõ gì thì tên công khai hiện tại (bị ẩn thì "Nhà đầu tư #<số>")
  const name = nickChanged && nick.trim() ? nick.trim() : profile?.display ?? "Bạn";

  function set<K extends keyof Avatar>(k: K, v: Avatar[K]) {
    setA((x) => ({ ...x, [k]: v }));
    if (k === "outfit" || k === "cloth") setPlain(true);
    setNotice(null);
    setError(null);
  }

  /** Lưu biệt danh trước (có thể bị từ chối: trùng, sai luật, đã đổi trong giải), rồi tới ngoại hình */
  async function save() {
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
        setBase(r.avatar);
        setA(r.avatar);
      }
      setNotice(null);
      setToast(nickSaved && avatarChanged ? "Đã lưu biệt danh và nhân vật." : nickSaved ? "Đã lưu biệt danh." : "Đã lưu nhân vật.");
      router.refresh();
    } catch (err) {
      setError(errMessage(err, nickChanged && !nickSaved ? "Không lưu được biệt danh." : "Không lưu được nhân vật.").message);
      if (nickSaved) router.refresh();   // biệt danh đã lưu dù ngoại hình lỗi
    } finally {
      setBusy(false);
    }
  }

  function discard() {
    setA(base);
    setNick(nickBase);
    setNotice(null);
    setError(null);
  }

  function roll() {
    setA({ ...randomAvatar(), medal: a.medal, medal_kind: a.medal_kind });
    setPlain(true);
    setDice((n) => n + 1);
    setNotice(null);
    setError(null);
  }

  function playPose(k: Pose) {
    setPose({ kind: k, at: performance.now() });
    setPosing(k);
  }

  // Phím động tác sáng trong lúc nhân vật diễn (3 giây, như AvatarStage)
  useEffect(() => {
    if (!posing) return;
    const t = setTimeout(() => setPosing(null), 3000);
    return () => clearTimeout(t);
  }, [posing, pose]);

  const wearing = gown && !plain;
  const accent = wearing ? GOWN_ACCENT : AVATAR_PALETTE.cloth[a.cloth] ?? AVATAR_PALETTE.cloth[0];

  return (
    <MotionConfig reducedMotion="user">
    <main className="flex flex-col gap-4 sm:gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <nav aria-label="Đường dẫn" className="mb-1 text-[13px]"><Link href={CONTESTS_HREF} className="text-muted hover:text-fg">← Giải đấu</Link></nav>
          <h1 className="m-0 font-brand text-2xl font-extrabold tracking-tight">Studio nhân vật</h1>
          <p className="m-0 text-sm text-muted">Nhân vật đứng trên bục vinh quang, thẻ thành tích và hội trường lễ trao giải. Sửa lúc nào cũng được.</p>
        </div>
      </div>
      <div className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        {/* Sân khấu trình diễn: đèn chiếu, bục phát sáng theo màu trang phục, phím động tác */}
        <section aria-label="Sân khấu" className="game-card flex min-w-0 flex-col gap-3 self-start rounded-2xl p-3 sm:p-4 lg:sticky lg:top-4">
          <AvatarStage avatar={a} name={name} pose={pose} accent={accent} gown={wearing} height={400} />
          <PoseKeys active={posing} onPose={playPose} />
          {profile?.hidden && (
            <p className="m-0 text-[13px] text-muted">Biệt danh đang bị ẩn: bảng tên hiện <b className="font-semibold text-fg">{profile.display}</b>.</p>
          )}
        </section>
        {/* Bảng tùy chỉnh */}
        <section aria-labelledby="avatar-deck-h" className="game-card flex min-w-0 flex-col gap-5 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 id="avatar-deck-h" className="m-0 text-base font-semibold">Tùy chỉnh</h2>
            <button type="button" onClick={roll}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-fg/10 bg-game-elev-3 px-3.5 text-[13px] font-semibold shadow-[0_3px_0_0_var(--color-game-shadow)] transition-all hover:border-fg/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos active:translate-y-[2px] active:shadow-[0_1px_0_0_var(--color-game-shadow)]">
              <motion.span key={dice} initial={dice ? { rotate: -360, scale: 0.7 } : false} animate={{ rotate: 0, scale: 1 }}
                transition={{ type: "spring", stiffness: 260, damping: 14 }} className="inline-flex">
                <Dices className="size-4.5 text-medal-gold" strokeWidth={1.75} aria-hidden="true" />
              </motion.span>
              Ngẫu nhiên
            </button>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="avatar-nickname" className="text-sm font-semibold">Biệt danh giải đấu</label>
            <input id="avatar-nickname" value={nick} maxLength={20} autoComplete="off" spellCheck={false}
              disabled={nicknameLocked} aria-describedby="avatar-nickname-hint" placeholder="Ví dụ: Lua_mua"
              onChange={(e) => { setNick(e.target.value); setNotice(null); setError(null); }}
              className="h-11 w-full rounded-xl border border-field-line bg-sunken px-3.5 text-[15px] font-semibold text-fg placeholder:font-normal placeholder:text-faint focus:border-pos focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-pos)_25%,transparent)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60" />
            <p id="avatar-nickname-hint" className="m-0 text-xs text-muted">
              {nicknameLocked
                ? "Bạn đã đổi biệt danh trong giải này; đổi lại được từ giải sau."
                : "3 – 20 ký tự: chữ, số, dấu gạch dưới. Hiện trên bảng xếp hạng và bảng tên; mỗi giải đổi được một lần."}
            </p>
          </div>
          <Swatches label="Màu da" colors={AVATAR_PALETTE.skin} names={SKIN_LABELS} value={a.skin} onChange={(v) => set("skin", v)} />
          <div className="grid gap-5 border-t border-fg/10 pt-5">
            <Choices label="Kiểu tóc" options={STYLES} value={a.style} onChange={(v) => set("style", v)} />
            <Swatches label="Màu tóc" colors={AVATAR_PALETTE.hair} names={HAIR_LABELS} value={a.hair} onChange={(v) => set("hair", v)} />
          </div>
          <div className="grid gap-5 border-t border-fg/10 pt-5">
            {gown && (
              <div className="grid gap-2">
                <Choices label="Đang xem" value={plain ? "plain" : "gown"} options={[["gown", "Áo Dài Trao Giải"], ["plain", "Trang phục thường"]]} onChange={(v) => setPlain(v === "plain")} />
                <p className="m-0 text-[13px] text-muted">Ra lễ, nhân vật mặc Áo Dài Trao Giải; khăn đóng thay mũ, nơ và che tóc búi, tóc dựng. Muốn mặc trang phục thường thì cởi áo trong <Link href={`${GAMES_HREF}?muc=tui-do`} className="font-semibold text-pos hover:underline">Túi đồ</Link>.</p>
              </div>
            )}
            <Choices label="Trang phục" options={OUTFITS} value={a.outfit} onChange={(v) => set("outfit", v)} />
            <Swatches label="Màu trang phục" colors={AVATAR_PALETTE.cloth} names={CLOTH_LABELS} value={a.cloth} onChange={(v) => set("cloth", v)} />
          </div>
          <div className="grid gap-5 border-t border-fg/10 pt-5">
            <Choices label="Phụ kiện" options={ACCS} value={a.acc} onChange={(v) => set("acc", v)} />
            {medals.length > 0 ? (
              <Choices label="Huy chương đeo trên ngực" value={a.medal ?? ""}
                options={[["", "Không đeo"], ...medals.map((m): [string, string] => [m.code, `${MEDAL_STYLE[m.kind].label} · ${m.contest}`])]}
                onChange={(v) => {
                  const m = medals.find((x) => x.code === v);
                  setA((x) => ({ ...x, medal: m?.code ?? null, medal_kind: m?.kind }));
                  setNotice(null);
                  setError(null);
                }} />
            ) : (
              <p className="m-0 text-[13px] text-muted">Nhận giải ở một giải đấu để có huy chương đeo trên nhân vật.</p>
            )}
          </div>
          {/* Thanh lưu: dính đáy màn hình trên điện thoại để luôn bấm được */}
          <div className="sticky bottom-0 -mx-4 -mb-4 flex flex-col gap-2 rounded-b-2xl border-t border-fg/10 bg-game-elev-1/95 py-3 pr-16 pl-4 backdrop-blur-md sm:-mx-5 sm:-mb-5 sm:pl-5">
            <div className="flex flex-wrap items-center justify-end gap-2">
              <span className="mr-auto text-xs text-muted">
                {dirty ? `Chưa lưu: ${[avatarChanged && "ngoại hình", nickChanged && "biệt danh"].filter(Boolean).join(", ")}` : "Đã lưu mọi thay đổi"}
              </span>
              {(!sameAvatar(a, base) || nickChanged) && <Button variant="ghost" disabled={busy} onClick={discard}>Bỏ thay đổi</Button>}
              <button type="button" disabled={busy || !dirty || locked} onClick={() => void save()}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-pos px-5 text-sm font-semibold text-on-pos shadow-[0_10px_24px_-12px_var(--color-pos)] transition-colors hover:bg-pos-hover disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none">
                <Save className="size-4" strokeWidth={2} aria-hidden="true" />{busy ? "Đang lưu…" : "Lưu nhân vật"}
              </button>
            </div>
            {locked && <p role="note" className="m-0 text-sm text-event">Lễ trao giải đang diễn ra: lưu nhân vật được sau khi lễ kết thúc.</p>}
            {notice && <p role="status" className="m-0 text-sm text-muted">{notice}</p>}
            {error && <p role="alert" className="m-0 text-sm text-neg">{error}</p>}
          </div>
        </section>
      </div>
      <AnimatePresence>
        {toast && <SavedToast key={toast} text={toast} shareHref={shareHref} onClose={closeToast} />}
      </AnimatePresence>
    </main>
    </MotionConfig>
  );
}
