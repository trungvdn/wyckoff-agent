"use client";

import {
  ArrowRight, Award, BookOpen, CandlestickChart, Check, CircleCheck, Compass, Crown, Flame, Gem, Gift, LocateFixed, Lock, Search,
  ShieldCheck, Star, X, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { MamMascot } from "@/components/common/MamMascot";
import { Toast, type ToastMessage } from "@/components/ui/Toast";
import { ApiError, claimJourneyStage } from "@/lib/api";
import { fmtInt } from "@/lib/format";
import { CERT_HREF, GEM_SHOP_HREF } from "@/lib/market";
import type { Journey, JourneyChest, JourneyStage } from "@/lib/types";

// Biểu tượng từng chặng: sách, biểu đồ nến, kính lúp, khiên, vương miện
const STAGE_ICONS: LucideIcon[] = [BookOpen, CandlestickChart, Search, ShieldCheck, Crown];
const STATUS_LABEL = { done: "Đã hoàn thành", current: "Đang thực hiện", locked: "Đang khóa" } as const;
const GOAL_ID = "dich";            // rương đích cuối đường: phần thưởng của chặng 5

/* Hình học đường mòn (px): các mục xếp dọc cách nhau STEP, lệch ngang theo OFFSETS quanh trục giữa để thành hình chữ S.
   Thứ tự: chặng 1, chặng 2, rương giữa, chặng 3, chặng 4, chặng 5, rương đích. */
const PATH_W = 400;
const STEP = 150;
const TOP = 110;
const OFFSETS = [0, 84, 104, 24, -80, -90, 0];
const PATH_H = TOP + STEP * (OFFSETS.length - 1) + 120;
const point = (i: number) => ({ x: PATH_W / 2 + OFFSETS[i], y: TOP + STEP * i });

type Item =
  | { kind: "stage"; id: string; stage: JourneyStage }
  | { kind: "chest"; id: string; chest: JourneyChest }
  | { kind: "goal"; id: string; stage: JourneyStage };

/** Các mục trên đường mòn theo thứ tự đi: rương giữa đứng sau chặng `after` của nó, rương đích sau chặng 5. */
function pathItems(data: Journey): Item[] {
  const items: Item[] = [];
  for (const s of data.stages) {
    items.push({ kind: "stage", id: s.id, stage: s });
    for (const ch of data.chests.filter((c) => c.after === s.id)) items.push({ kind: "chest", id: ch.id, chest: ch });
  }
  const last = data.stages[data.stages.length - 1];
  items.push({ kind: "goal", id: GOAL_ID, stage: last });
  return items;
}

/** Đã tới được mục này chưa (để tô đoạn đường đã đi): chặng không khóa, rương có chặng trước đã xong. */
const reached = (it: Item) => (it.kind === "chest" ? it.chest.status === "done" : it.kind === "goal" ? it.stage.status === "done" : it.stage.status !== "locked");
const claimable = (it: Item) => (it.kind === "chest" ? it.chest.claimable : it.stage.claimable);

/** Mục được chọn sẵn: phần thưởng đang chờ nhận, nếu không thì chặng đang làm, nếu không thì rương đích. */
function focusId(items: Item[]): string {
  const pick = items.find((it) => it.kind !== "goal" && claimable(it))
    ?? items.find((it) => it.kind === "stage" && it.stage.status === "current")
    ?? items[items.length - 1];
  return pick.id;
}

/** Đường cong mềm qua các điểm: mỗi đoạn là Bézier bậc ba, hai điểm điều khiển ở giữa theo chiều dọc. */
function curve(points: { x: number; y: number }[]): string {
  if (points.length < 2) return "";
  return points.slice(1).reduce((d, p, k) => {
    const a = points[k];
    const my = (a.y + p.y) / 2;
    return `${d} C ${a.x} ${my}, ${p.x} ${my}, ${p.x} ${p.y}`;
  }, `M ${points[0].x} ${points[0].y}`);
}

/** Chiều cao còn lại của màn hình cho trang (từ 1024px): cao cửa sổ trừ phần phía trên trang (menu hàng trên nếu có,
 *  lề khung #content), lề dưới và footer chung của layout. Ghi vào biến CSS `--journey-h` của phần tử, không qua state.
 *  Đo lại khi đổi cỡ cửa sổ, khi khung #content đổi cỡ (thu gọn dock, chuyển menu lên trên). */
function useFitViewport(ref: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const el = ref.current;
    const content = document.getElementById("content");
    if (!el || !content) return;
    const fit = () => {
      const cs = getComputedStyle(content);
      // Footer chung nằm trong #content (cách bằng row-gap) hoặc ngay sau #content (layout hiện tại, không gap)
      const inner = content.querySelector(":scope > footer");
      const after = content.parentElement?.querySelector(":scope > footer");
      const below = parseFloat(cs.paddingBottom)
        + (inner ? inner.getBoundingClientRect().height + parseFloat(cs.rowGap || "0") : after ? after.getBoundingClientRect().height : 0);
      const top = el.getBoundingClientRect().top + window.scrollY;
      el.style.setProperty("--journey-h", `${Math.max(480, Math.floor(window.innerHeight - top - below))}px`);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(content);
    window.addEventListener("resize", fit);
    return () => { ro.disconnect(); window.removeEventListener("resize", fit); };
  }, [ref]);
}

/* ---------- Đường mòn ---------- */

/** Rương kho báu vẽ bằng SVG: vàng khi đã tới, xám khi còn khóa; mở nắp khi đã nhận. */
function ChestArt({ tone, open, className }: { tone: "gold" | "locked"; open: boolean; className?: string }) {
  const face = tone === "gold" ? "fill-journey-gold" : "fill-journey-locked";
  const deep = tone === "gold" ? "fill-journey-gold-deep" : "fill-journey-locked-deep";
  return (
    <svg viewBox="0 0 64 60" aria-hidden="true" className={className}>
      {open ? (
        <>
          <path d="M8 22 L14 4 Q32 -2 50 4 L56 22 Z" className={deep} />
          <rect x="8" y="22" width="48" height="8" className="fill-brand-bg" />
          <path d="M22 26 l4 -6 l4 6 l-4 4 Z M34 26 l4 -6 l4 6 l-4 4 Z" className="fill-journey-done" />
        </>
      ) : (
        <path d="M8 30 V20 Q8 8 32 8 Q56 8 56 20 V30 Z" className={face} />
      )}
      <rect x="6" y="28" width="52" height="28" rx="5" className={face} />
      <rect x="6" y="28" width="52" height="5" className={deep} />
      <rect x="15" y={open ? 28 : 9} width="6" height={open ? 28 : 47} className={deep} />
      <rect x="43" y={open ? 28 : 9} width="6" height={open ? 28 : 47} className={deep} />
      <rect x="26" y="26" width="12" height="13" rx="2.5" className={deep} />
      <circle cx="32" cy="31.5" r="2" className="fill-brand-bg" />
      <rect x="31" y="32" width="2" height="4" className="fill-brand-bg" />
    </svg>
  );
}

/** Vòng tiến độ quanh nút chặng đang làm: tỷ lệ nhiệm vụ đã xong. */
function ProgressRing({ done, total }: { done: number; total: number }) {
  const r = 45;
  const len = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className="pointer-events-none absolute top-1/2 left-1/2 size-[100px] -translate-x-1/2 -translate-y-1/2 -rotate-90">
      <circle cx="50" cy="50" r={r} fill="none" strokeWidth="7" className="stroke-journey-path" />
      <circle cx="50" cy="50" r={r} fill="none" strokeWidth="7" strokeLinecap="round" className="stroke-journey-done transition-[stroke-dasharray] duration-500"
        strokeDasharray={`${total ? (done / total) * len : 0} ${len}`} />
    </svg>
  );
}

/** Bong bóng nhún nhảy phía trên nút (Bắt đầu, Tiếp tục, Nhận thưởng, Mở rương). */
function Bubble({ children, tone = "done" }: { children: ReactNode; tone?: "done" | "gold" }) {
  return (
    <span className="pointer-events-none absolute bottom-full left-1/2 mb-4 -translate-x-1/2 motion-safe:animate-journey-bob">
      <span className={cx("relative block rounded-xl border-2 bg-brand-bg px-3 py-1 text-xs font-extrabold tracking-wide whitespace-nowrap uppercase shadow-lg",
        tone === "gold" ? "border-journey-gold text-journey-gold" : "border-journey-done text-journey-done")}>
        {children}
        <span className={cx("absolute top-full left-1/2 size-2.5 -translate-x-1/2 -translate-y-1.5 rotate-45 border-r-2 border-b-2 bg-brand-bg",
          tone === "gold" ? "border-journey-gold" : "border-journey-done")} />
      </span>
    </span>
  );
}

/** Lớp nút 3D: đế dày phía dưới, lún xuống khi bấm. */
const PRESS = "transition-[translate,border-width] duration-75 active:translate-y-[4px] active:border-b-[2px]";

/** Badge gọn phía trên nút chặng đang làm: chấm sáng nhịp nhẹ, không phải nút bấm (nút Tiếp tục nhiệm vụ ở thẻ bên phải). */
function StatusBadge() {
  return (
    <span className="pointer-events-none absolute bottom-full left-1/2 mb-3 -translate-x-1/2">
      <span className="flex items-center gap-1.5 rounded-full border border-journey-done/50 bg-brand-bg/90 px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap text-journey-done shadow-md">
        <span aria-hidden="true" className="relative flex size-2">
          <span className="absolute inset-0 rounded-full bg-journey-done opacity-75 motion-safe:animate-ping" />
          <span className="relative size-2 rounded-full bg-journey-done" />
        </span>
        Đang thực hiện
      </span>
    </span>
  );
}

/** Hào quang quanh mục đang xem trên đường mòn (khác vị trí linh vật: linh vật luôn ở chặng đang làm). */
const SELECTED_GLOW = "ring-2 ring-journey-done ring-offset-4 ring-offset-brand-bg shadow-[0_0_20px_color-mix(in_oklab,var(--color-journey-done)_40%,transparent)]";

function PathNode({ item, selected, onSelect }: { item: Item; selected: boolean; onSelect: (id: string, el: HTMLElement) => void }) {
  const ring = cx("outline-none focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-white/60", selected && SELECTED_GLOW);

  if (item.kind === "stage") {
    const s = item.stage;
    const Icon = STAGE_ICONS[s.number - 1] ?? BookOpen;
    const tone = s.claimable ? "bg-journey-gold border-journey-gold-deep text-brand-on"
      : s.status === "locked" ? "bg-journey-locked border-journey-locked-deep text-journey-locked-fg"
        : "bg-journey-done border-journey-done-deep text-white";
    const bubble = s.claimable ? <Bubble tone="gold">Nhận thưởng</Bubble>
      : s.status === "current" ? <StatusBadge /> : null;
    return (
      <>
        <span className="relative grid size-[72px] place-items-center">
          {s.status === "current" && <ProgressRing done={s.done_count} total={s.missions.length} />}
          {bubble}
          <button type="button" onClick={(e) => onSelect(s.id, e.currentTarget)} aria-pressed={selected}
            aria-label={`Chặng ${s.number}: ${s.title}, ${STATUS_LABEL[s.status].toLowerCase()}`}
            className={cx("relative grid size-[72px] cursor-pointer place-items-center rounded-full border-b-[6px]", !selected && "shadow-lg shadow-black/40", PRESS, tone, ring)}>
            {s.status === "done" && !s.claimable ? <Check aria-hidden="true" className="size-9" strokeWidth={3.5} />
              : s.claimable ? <Gift aria-hidden="true" className="size-8" strokeWidth={2.4} />
                : <Icon aria-hidden="true" className="size-8" strokeWidth={2.2} />}
            {s.status === "locked" && (
              <span className="absolute -right-1 -bottom-1 grid size-6 place-items-center rounded-full border-2 border-brand-bg bg-journey-locked-deep">
                <Lock aria-hidden="true" className="size-3 text-journey-locked-fg" strokeWidth={2.6} />
              </span>
            )}
          </button>
        </span>
        <span className={cx("max-w-40 rounded-md bg-brand-bg/85 px-1.5 py-0.5 text-center text-xs leading-tight font-bold", s.status === "current" ? "mt-5" : "mt-2", s.status === "locked" ? "text-journey-locked-fg" : "text-white")}>
          {s.number}. {s.title}
        </span>
        {s.status === "current" && (
          <span className="rounded-md bg-brand-bg/85 px-1.5 text-[11px] text-white/60 tabular-nums">{fmtInt(s.done_count)}/{fmtInt(s.missions.length)} nhiệm vụ</span>
        )}
      </>
    );
  }

  const goal = item.kind === "goal";
  const open = goal ? item.stage.claimed : item.chest.claimed;
  const ready = goal ? item.stage.claimable : item.chest.claimable;
  const tone = goal || ready || open ? "gold" : "locked";
  const xp = goal ? item.stage.xp : item.chest.xp;
  const gems = goal ? item.stage.gems : item.chest.gems;
  const title = goal ? "Rương đích" : item.chest.title;
  return (
    <>
      <span className={cx("relative grid place-items-center", goal ? "size-24" : "size-16")}>
        {goal && !open && <span aria-hidden="true" className="absolute -inset-4 rounded-full bg-journey-gold/40 blur-xl motion-safe:animate-journey-glow" />}
        {ready && <Bubble tone="gold">Mở rương</Bubble>}
        <button type="button" onClick={(e) => onSelect(item.id, e.currentTarget)} aria-pressed={selected}
          aria-label={`${title}: ${ready ? "mở được" : open ? "đã mở" : "chưa mở khóa"}`}
          className={cx("relative cursor-pointer rounded-2xl transition-transform duration-75 hover:scale-105 active:translate-y-[3px]", ring,
            ready && "motion-safe:animate-journey-wiggle")}>
          <ChestArt tone={tone} open={open} className={cx("drop-shadow-[0_6px_0_rgb(0_0_0/0.35)]", goal ? "size-24" : "size-16", open && "opacity-70")} />
        </button>
      </span>
      <span className={cx("mt-1.5 rounded-md bg-brand-bg/85 px-1.5 text-xs font-bold", tone === "gold" ? "text-journey-gold" : "text-journey-locked-fg")}>{title}</span>
      {goal && !open ? (
        <span className="mt-0.5 rounded-md bg-brand-bg/85 px-1.5 text-[11px] font-semibold text-journey-gold tabular-nums drop-shadow-[0_0_6px_var(--color-journey-gold)]">
          Mở khóa {[xp > 0 && `+${fmtInt(xp)} XP`, gems > 0 && `+${fmtInt(gems)} Ngọc`].filter(Boolean).join(" & ")}
        </span>
      ) : (
        <span className="flex items-center gap-2 rounded-md bg-brand-bg/85 px-1.5 text-[11px] text-white/60 tabular-nums">
          {xp > 0 && <span>+{fmtInt(xp)} XP</span>}
          {gems > 0 && <span>+{fmtInt(gems)} Ngọc</span>}
        </span>
      )}
    </>
  );
}

/** Vị trí của linh vật: chặng đang làm; chưa có chặng đang làm thì chặng xa nhất đã mở, không có thì chặng 1. */
function mascotIndex(items: Item[]): number {
  const current = items.findIndex((it) => it.kind === "stage" && it.stage.status === "current");
  if (current >= 0) return current;
  let open = items.findIndex((it) => it.kind === "stage");
  items.forEach((it, i) => { if (it.kind === "stage" && it.stage.status !== "locked") open = i; });
  return Math.max(0, open);
}

const CHEER = "Tuyệt vời! Cùng chinh phục chặng tiếp theo nhé!";
const CHEER_MS = 6000;
const MASCOT_GAP = 86;   // px từ tâm nút chặng tới tâm linh vật: ngoài vòng tiến độ 100px

const MASCOT_KEY = "mamola.journey.mascot";   // vị trí linh vật lần xem trước (chỉ máy này), để trượt từ đó tới chặng mới
function readMascot(): number | null {
  try {
    const v = Number(localStorage.getItem(MASCOT_KEY));
    return Number.isInteger(v) && v >= 0 ? v : null;
  } catch { return null; }
}
function saveMascot(i: number) {
  try { localStorage.setItem(MASCOT_KEY, String(i)); } catch { /* chế độ riêng tư: bỏ qua */ }
}

/** Cáo Mầm đứng cạnh nút chặng đang làm, phía không có đường cong đi tới (lệch phải thì đứng bên trái và ngược lại).
 *  Chặng đổi (nhận thưởng ngay tại trang, hoặc làm xong nhiệm vụ ở trang khác rồi quay lại) thì trượt từ chặng cũ sang
 *  chặng mới và hiện lời động viên vài giây. Chỉ dựng sau khi vào trang vì vị trí cũ đọc từ localStorage. */
function PathMascot({ idx, count }: { idx: number; count: number }) {
  const [shown, setShown] = useState<number | null>(null);
  const [cheer, setCheer] = useState(false);
  const shownRef = useRef<number | null>(null);

  useEffect(() => {
    const timers: number[] = [];
    const go = (ms: number, i: number, celebrate: boolean) => timers.push(window.setTimeout(() => {
      shownRef.current = i;
      setShown(i);
      if (celebrate) setCheer(true);
      saveMascot(i);
    }, ms));
    const from = shownRef.current ?? readMascot();
    if (from !== null && from < idx && from < count) {
      go(0, from, false);                 // đứng ở chặng cũ một nhịp rồi trượt sang chặng mới
      go(450, idx, true);
    } else {
      go(0, idx, false);
    }
    return () => timers.forEach(clearTimeout);
  }, [idx, count]);

  useEffect(() => {
    if (!cheer) return;
    const t = setTimeout(() => setCheer(false), CHEER_MS);
    return () => clearTimeout(t);
  }, [cheer]);

  if (shown === null) return null;
  const p = point(shown);
  const side = OFFSETS[shown] >= 0 ? -1 : 1;
  return (
    // Điểm neo rộng 0 ở đáy linh vật; khối linh vật và bong bóng canh giữa, mọc lên trên nên bong bóng không đẩy linh vật xuống
    <div aria-hidden={!cheer} className="pointer-events-none absolute z-[15] w-0 transition-[left,top] duration-700 ease-out motion-reduce:transition-none"
      style={{ left: `calc(${(p.x / PATH_W) * 100}% + ${side * MASCOT_GAP}px)`, top: p.y + 42 }}>
      <div className="absolute bottom-0 left-1/2 w-max -translate-x-1/2">
        <MamMascot size="md" animate tone="dark" bubbleSide="top" speechBubble={cheer ? CHEER : undefined} />
      </div>
    </div>
  );
}

function WindingPath({ items, current, selected, onSelect, nodeRefs }: {
  items: Item[]; current: number; selected: string; onSelect: (id: string, el: HTMLElement) => void;
  nodeRefs: RefObject<Map<string, HTMLDivElement>>;
}) {
  const points = items.map((_, i) => point(i));
  let last = 0;                                       // mục xa nhất đã tới: đoạn tới đó sáng màu
  items.forEach((it, i) => { if (reached(it)) last = i; });
  return (
    // Rộng tối đa PATH_W, co theo khung trên điện thoại: tọa độ ngang tính theo %, SVG giãn ngang (nét giữ nguyên độ dày)
    <div className="relative mx-auto w-full shrink-0" style={{ maxWidth: PATH_W, height: PATH_H }}>
      <svg viewBox={`0 0 ${PATH_W} ${PATH_H}`} preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 size-full overflow-visible">
        <path d={curve(points.slice(last))} fill="none" strokeWidth="8" strokeLinecap="round" strokeDasharray="14 14" vectorEffect="non-scaling-stroke" className="stroke-journey-path" />
        <path d={curve(points.slice(0, last + 1))} fill="none" strokeWidth="10" strokeLinecap="round" vectorEffect="non-scaling-stroke" className="stroke-journey-done" />
      </svg>
      <PathMascot idx={current} count={items.length} />
      {items.map((it, i) => {
        const p = points[i];
        const half = it.kind === "goal" ? 48 : it.kind === "chest" ? 32 : 36;
        return (
          <div key={it.id} ref={(el) => { if (el) nodeRefs.current.set(it.id, el); else nodeRefs.current.delete(it.id); }}
            className={cx("absolute flex -translate-x-1/2 flex-col items-center", it.id === selected ? "z-20" : "z-10")}
            style={{ left: `${(p.x / PATH_W) * 100}%`, top: p.y - half }}>
            <PathNode item={it} selected={it.id === selected} onSelect={onSelect} />
          </div>
        );
      })}
    </div>
  );
}

/* ---------- Bảng trạng thái, nhiệm vụ ---------- */

function TopStats({ data }: { data: Journey }) {
  const pill = "flex h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 text-sm font-bold tabular-nums";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className={pill} title="Chuỗi ngày học liên tục: học xong bài hoặc làm quiz mỗi ngày">
        <Flame aria-hidden="true" className="size-4 text-journey-gold" fill="currentColor" />
        {fmtInt(data.streak)} ngày<span className="sr-only"> học liên tục</span>
      </span>
      <span className={pill} title="Sao kinh nghiệm đã nhận">
        <Star aria-hidden="true" className="size-4 text-journey-gold" fill="currentColor" />{fmtInt(data.xp)} XP
      </span>
      <Link href={GEM_SHOP_HREF} title="Cửa hàng Ngọc"
        className={cx(pill, "group border-journey-done/40 text-journey-done transition hover:border-journey-done hover:bg-journey-done/15")}>
        <Gem aria-hidden="true" className="size-4" />{fmtInt(data.gems)} Ngọc
        <ArrowRight aria-hidden="true" className="size-4 transition-transform group-hover:translate-x-0.5" />
      </Link>
      <Link href={CERT_HREF} title="Chứng nhận năng lực đầu tư và bài thi tổng hợp"
        className={cx(pill, "border-cert-gold/40 text-cert-gold-fg transition hover:border-cert-gold hover:bg-cert-gold/15")}>
        <Award aria-hidden="true" className="size-4" />Chứng nhận
      </Link>
    </div>
  );
}

function ChapterBanner({ data }: { data: Journey }) {
  const done = data.stages.filter((s) => s.status === "done").length;
  const total = data.stages.length;
  return (
    <div className="rounded-2xl border border-journey-done/30 bg-journey-done/15 px-4 py-3 backdrop-blur-md">
      <h1 className="m-0 flex items-center gap-1.5 text-xs font-semibold text-white/70">
        <Compass aria-hidden="true" className="size-4 text-journey-done" />Hành trình đầu tư
      </h1>
      <p className="m-0 mt-1 text-base font-extrabold tracking-wide text-journey-done uppercase">Chương 1: Khởi đầu vững chắc</p>
      <div className="mt-2 flex items-center gap-3">
        <span role="progressbar" aria-label="Số chặng đã hoàn thành" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}
          className="h-2.5 flex-1 overflow-hidden rounded-full bg-journey-path">
          <span className="block h-full rounded-full bg-journey-done transition-[width] duration-500" style={{ width: `${(done / total) * 100}%` }} />
        </span>
        <span className="text-xs font-bold text-white/80 tabular-nums">{fmtInt(done)}/{fmtInt(total)} chặng</span>
      </div>
    </div>
  );
}

function Rewards({ xp, gems }: { xp: number; gems: number }) {
  return (
    <div className="flex flex-wrap gap-2">
      {xp > 0 && (
        <span className="flex items-center gap-1 rounded-lg bg-journey-gold/15 px-2.5 py-1 text-sm font-bold text-journey-gold tabular-nums">
          <Star aria-hidden="true" className="size-4" fill="currentColor" />+{fmtInt(xp)} XP
        </span>
      )}
      {gems > 0 && (
        <span className="flex items-center gap-1 rounded-lg bg-journey-done/15 px-2.5 py-1 text-sm font-bold text-journey-done tabular-nums">
          <Gem aria-hidden="true" className="size-4" />+{fmtInt(gems)} Ngọc
        </span>
      )}
    </div>
  );
}

/** Nút CTA 3D ở đáy thẻ: xanh ngọc (Tiếp tục), vàng (Nhận thưởng, Mở rương), xám (khóa, đã nhận). */
function Cta({ tone, href, onClick, disabled, children }: {
  tone: "done" | "gold" | "locked"; href?: string; onClick?: () => void; disabled?: boolean; children: ReactNode;
}) {
  const cls = cx("flex h-14 w-full shrink-0 items-center justify-center gap-2 rounded-2xl border-b-[5px] px-4 text-sm font-extrabold tracking-wide uppercase",
    tone === "done" && "border-journey-done-deep bg-journey-done text-brand-on hover:brightness-110",
    tone === "gold" && "border-journey-gold-deep bg-journey-gold text-brand-on hover:brightness-110",
    tone === "locked" && "cursor-not-allowed border-journey-locked-deep bg-journey-locked text-journey-locked-fg",
    tone !== "locked" && cx("cursor-pointer", PRESS), "disabled:cursor-progress disabled:opacity-70");
  if (href) return <Link href={href} className={cls}>{children}</Link>;
  return <button type="button" onClick={tone === "locked" ? undefined : onClick} disabled={disabled} aria-disabled={tone === "locked"} className={cls}>{children}</button>;
}

function StageBody({ stage }: { stage: JourneyStage }) {
  const open = stage.status === "current";
  return (
    <ol className="m-0 flex min-h-0 list-none flex-col gap-2 overflow-y-auto p-0">
      {stage.missions.map((m, i) => {
        const done = m.done || stage.claimed;
        return (
          <li key={m.id} className={cx("flex items-start gap-3 rounded-xl border px-3 py-2.5",
            done ? "border-journey-done/30 bg-journey-done/10" : "border-white/10 bg-white/5")}>
            {done
              ? <CircleCheck aria-hidden="true" className="mt-0.5 size-5 flex-none text-journey-done" />
              : <span aria-hidden="true" className="mt-0.5 size-5 flex-none rounded-full border-2 border-journey-path" />}
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className={cx("text-sm leading-snug", done ? "text-white/70" : stage.status === "locked" ? "text-white/55" : "text-white")}>
                {i + 1}. {m.title}
                {m.target > 1 && <span className="text-white/60 tabular-nums"> ({fmtInt(done ? m.target : m.count)}/{fmtInt(m.target)})</span>}
                <span className="sr-only">{done ? ", đã xong" : ", chưa xong"}</span>
              </span>
              {m.target > 1 && !done && (
                <span className="h-1.5 overflow-hidden rounded-full bg-journey-path">
                  <span className="block h-full rounded-full bg-journey-done" style={{ width: `${(m.count / m.target) * 100}%` }} />
                </span>
              )}
            </div>
            {open && !done && (
              <Link href={m.href} className="mt-0.5 flex flex-none items-center gap-0.5 text-xs font-semibold text-journey-done hover:underline">
                {m.action || "Làm ngay"}<ArrowRight aria-hidden="true" className="size-3.5" />
              </Link>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Thẻ chi tiết mục đang chọn trên đường mòn: chặng (nhiệm vụ con) hoặc rương (điều kiện mở). */
function DetailCard({ item, data, claiming, error, onClaim }: {
  item: Item; data: Journey; claiming: boolean; error: string | null; onClaim: (item: Item) => void;
}) {
  const total = data.stages.length;
  let head: { eyebrow: string; title: string; text: string; xp: number; gems: number; status: string; icon: ReactNode };
  let cta: ReactNode;
  let body: ReactNode = null;

  if (item.kind === "stage") {
    const s = item.stage;
    const Icon = STAGE_ICONS[s.number - 1] ?? BookOpen;
    const next = s.missions.find((m) => !m.done);
    head = { eyebrow: `Chặng ${s.number}/${total}`, title: s.title, text: s.goal, xp: s.xp, gems: s.gems, status: STATUS_LABEL[s.status],
      icon: <Icon aria-hidden="true" className="size-6" /> };
    body = <StageBody stage={s} />;
    cta = s.status === "locked" ? <Cta tone="locked"><Lock aria-hidden="true" className="size-4" />Hoàn thành chặng trước để mở</Cta>
      : s.claimable ? <Cta tone="gold" onClick={() => onClaim(item)} disabled={claiming}><Gift aria-hidden="true" className="size-5" />{claiming ? "Đang nhận…" : "Nhận thưởng"}</Cta>
        : s.claimed ? <Cta tone="locked"><Check aria-hidden="true" className="size-5" />Đã nhận thưởng</Cta>
          : <Cta tone="done" href={next?.href ?? "/khoa-hoc"}>Tiếp tục nhiệm vụ<ArrowRight aria-hidden="true" className="size-5" /></Cta>;
  } else {
    const goal = item.kind === "goal";
    const after = goal ? item.stage : data.stages.find((s) => s.id === item.chest.after);
    const ready = goal ? item.stage.claimable : item.chest.claimable;
    const open = goal ? item.stage.claimed : item.chest.claimed;
    const n = after?.number ?? total;
    head = {
      eyebrow: goal ? "Đích đến" : "Rương kho báu", title: goal ? "Rương đích" : item.chest.title,
      text: goal ? `Phần thưởng lớn nhất của hành trình: mở khi hoàn thành chặng ${n} ${after?.title ?? ""}.`
        : `Phần thưởng thêm giữa đường: mở khi hoàn thành chặng ${n} ${after?.title ?? ""}, không cần nhận thưởng chặng trước.`,
      xp: goal ? item.stage.xp : item.chest.xp, gems: goal ? item.stage.gems : item.chest.gems,
      status: open ? "Đã mở" : ready ? "Mở được" : "Đang khóa",
      icon: <ChestArt tone={ready || open || goal ? "gold" : "locked"} open={open} className="size-7" />,
    };
    cta = ready ? <Cta tone="gold" onClick={() => onClaim(item)} disabled={claiming}>{claiming ? "Đang mở…" : goal ? "Mở rương đích" : "Mở rương"}</Cta>
      : open ? <Cta tone="locked"><Check aria-hidden="true" className="size-5" />Đã mở rương</Cta>
        : <Cta tone="locked"><Lock aria-hidden="true" className="size-4" />Hoàn thành chặng {n} để mở</Cta>;
  }

  return (
    <section aria-label={head.title} className="flex min-h-0 flex-1 flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
      <div className="flex shrink-0 items-start gap-3">
        <span className="grid size-12 flex-none place-items-center rounded-2xl border border-journey-done/30 bg-journey-done/10 text-journey-done">{head.icon}</span>
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="m-0 flex flex-wrap items-center gap-x-2 text-xs font-bold tracking-wide text-white/60 uppercase">
            {head.eyebrow}<span aria-hidden="true">·</span><span className="text-journey-done normal-case">{head.status}</span>
          </p>
          <h2 className="m-0 text-xl leading-tight font-extrabold">{head.title}</h2>
        </div>
      </div>
      <p className="m-0 shrink-0 text-sm leading-relaxed text-white/75">{head.text}</p>
      <div className="shrink-0"><Rewards xp={head.xp} gems={head.gems} /></div>
      {body}
      <div className="flex-1" />
      {error && <p className="m-0 shrink-0 text-xs text-neg" role="alert">{error}</p>}
      {cta}
    </section>
  );
}

const FOOTNOTE = "Sao kinh nghiệm (XP) và Ngọc chỉ để ghi nhận quá trình học và thực hành, không đổi ra tiền. Phần thưởng không tính theo lãi lỗ.";

/** Bottom sheet trên màn hình hẹp (dưới 1024px): bấm một nút trên đường mòn thì hiện thẻ chi tiết ngay tại chỗ. */
function Sheet({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (closeRef.current?.offsetParent) closeRef.current.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      <button type="button" aria-label="Đóng" tabIndex={-1} onClick={onClose} className="absolute inset-0 cursor-default bg-black/60" />
      <div role="dialog" aria-modal="true" aria-label="Chi tiết chặng"
        className="absolute inset-x-0 bottom-0 flex max-h-[85dvh] flex-col gap-3 rounded-t-3xl border-t border-white/10 bg-brand-bg p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-white shadow-2xl">
        <div className="relative flex h-6 shrink-0 items-center justify-center">
          <span aria-hidden="true" className="h-1.5 w-12 rounded-full bg-white/20" />
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Đóng"
            className="absolute -top-1 right-0 grid size-9 cursor-pointer place-items-center rounded-full text-white/70 hover:bg-white/10">
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

/** /hanh-trinh (#95): đường mòn nút tròn 3D hình chữ S (5 chặng, rương giữa, rương đích) và thẻ chi tiết mục đang chọn.
 *  Từ 1024px: hai cột 60/40 vừa một màn hình, cột trái cuộn dọc đường mòn, cột phải cố định (chỉ số, thẻ nhiệm vụ, CTA).
 *  Hẹp hơn: đường mòn ở giữa, trang cuộn bình thường, bấm một nút thì bật bottom sheet. */
export function JourneyView({ initial }: { initial: Journey }) {
  const [data, setData] = useState(initial);
  const items = pathItems(data);
  // Hai trạng thái tách biệt: `currentId` là chặng đang làm (linh vật, badge Đang thực hiện đứng cố định ở đây, chỉ đổi
  // khi dữ liệu đổi), `selected` là mục người dùng đang xem ở thẻ bên phải (bấm nút trên đường mòn chỉ đổi mục này).
  const currentIdx = mascotIndex(items);
  const currentId = items[currentIdx]?.id ?? items[0].id;
  const [selected, setSelected] = useState(() => focusId(pathItems(initial)));
  const [sheetOpen, setSheetOpen] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastSeq = useRef(0);   // id mới cho mỗi thông báo để Toast hiện lại
  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const nodeRefs = useRef(new Map<string, HTMLDivElement>());
  const opener = useRef<HTMLElement | null>(null);
  const firstSelected = useRef(selected);
  useFitViewport(root);
  const item = items.find((it) => it.id === selected) ?? items[0];

  // Từ 1024px (cột trái tự cuộn): mở trang thì cuộn sẵn để mục đang chọn nằm giữa cột
  useEffect(() => {
    const box = scroller.current;
    const node = nodeRefs.current.get(firstSelected.current);
    if (!box || !node || box.scrollHeight <= box.clientHeight) return;
    const offset = node.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    box.scrollTo({ top: Math.max(0, offset - box.clientHeight / 2), behavior: "instant" });   // lần đầu: không trượt
  }, []);

  // Nút Vị trí hiện tại: cuộn mượt cột đường mòn về linh vật và xem lại chặng đang làm
  const locate = () => {
    const box = scroller.current;
    const node = nodeRefs.current.get(currentId);
    setSelected(currentId);
    setError(null);
    if (!box || !node) return;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const offset = node.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    box.scrollTo({ top: Math.max(0, offset + node.offsetHeight / 2 - box.clientHeight / 2), behavior: smooth ? "smooth" : "instant" });
  };

  const select = (id: string, el: HTMLElement) => {
    opener.current = el;
    setSelected(id);
    setError(null);
    setSheetOpen(true);                      // chỉ hiện dưới 1024px (lg:hidden)
  };
  const closeSheet = () => {
    setSheetOpen(false);
    opener.current?.focus();
  };
  const claim = async (it: Item) => {
    const id = it.kind === "goal" ? it.stage.id : it.id;
    setClaiming(true);
    setError(null);
    try {
      setData(await claimJourneyStage(id));
      const text = it.kind === "stage" ? `Đã nhận +${fmtInt(it.stage.xp)} XP và +${fmtInt(it.stage.gems)} Ngọc ở chặng ${it.stage.title}.`
        : it.kind === "goal" ? `Đã mở rương đích: +${fmtInt(it.stage.xp)} XP và +${fmtInt(it.stage.gems)} Ngọc.`
          : `Đã mở ${it.chest.title.toLowerCase()}: +${fmtInt(it.chest.gems)} Ngọc.`;
      setToast({ id: ++toastSeq.current, text });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không nhận được thưởng. Thử lại sau.");
    } finally {
      setClaiming(false);
    }
  };
  const card = <DetailCard item={item} data={data} claiming={claiming} error={error} onClaim={claim} />;

  return (
    // Giá trị đầu (trước khi đo) ứng với dock bên trái: 100dvh − lề trên 24 − lề dưới 32 − footer 45 − khoảng cách 20
    <div ref={root}
      className="overflow-hidden rounded-2xl border border-white/10 bg-brand-bg text-white shadow-2xl shadow-black/40 [--journey-h:calc(100dvh-109px)] lg:grid lg:h-(--journey-h) lg:grid-cols-[3fr_2fr]">
      <div className="relative lg:min-h-0">
        {/* Nền chấm gắn theo nội dung (`local`) nên cuộn cùng đường mòn, phủ hết chiều cao cuộn, không lộ mảng trống */}
        <div ref={scroller} className="no-scrollbar relative flex flex-col gap-5 p-4 pb-16 sm:p-6 sm:pb-16 lg:h-full lg:overflow-y-auto lg:overscroll-contain lg:scroll-smooth"
          style={{ backgroundImage: "radial-gradient(var(--color-journey-dot) 1.5px, transparent 1.5px)", backgroundSize: "22px 22px", backgroundAttachment: "local" }}>
          <div className="lg:hidden"><TopStats data={data} /></div>
          {/* Dải dính phủ cả lề trên của khung cuộn và mờ dần xuống dưới: đường mòn cuộn qua không lộ ra phía trên tiêu đề chương */}
          <div className="z-30 lg:sticky lg:-top-6 lg:-mx-6 lg:-mt-6 lg:bg-linear-to-b lg:from-brand-bg lg:from-75% lg:to-transparent lg:px-6 lg:pt-6 lg:pb-4">
            <ChapterBanner data={data} />
          </div>
          <WindingPath items={items} current={currentIdx} selected={selected} onSelect={select} nodeRefs={nodeRefs} />
          <p className="m-0 text-center text-xs text-white/50 lg:hidden">{FOOTNOTE}</p>
        </div>
        <button type="button" onClick={locate}
          className="absolute right-4 bottom-4 z-40 flex h-11 cursor-pointer items-center gap-2 rounded-full border border-journey-done/50 bg-brand-bg/90 px-4 text-sm font-bold text-journey-done shadow-lg shadow-black/50 backdrop-blur-md transition hover:border-journey-done hover:bg-journey-done/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-journey-done max-lg:hidden">
          <LocateFixed aria-hidden="true" className="size-4" />Vị trí hiện tại
        </button>
      </div>

      <aside aria-label="Trạng thái và nhiệm vụ" className="flex min-h-0 flex-col gap-4 border-l border-white/10 p-5 max-lg:hidden">
        <TopStats data={data} />
        {card}
        <p className="m-0 shrink-0 text-xs text-white/50">{FOOTNOTE}</p>
      </aside>

      {sheetOpen && <Sheet onClose={closeSheet}>{card}</Sheet>}
      <Toast toast={toast} />
    </div>
  );
}
