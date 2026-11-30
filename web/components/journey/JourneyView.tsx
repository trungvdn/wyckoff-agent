"use client";

import { ArrowRight, BookOpen, CandlestickChart, Check, Circle, CircleCheck, Gem, Lock, Play, ScanSearch, ShieldCheck, Star, Vault, X, type LucideIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { FinMamLogo } from "@/components/common/FinMamLogo";
import { cx } from "@/components/ui/Card";
import { Toast, type ToastMessage } from "@/components/ui/Toast";
import { ApiError, claimJourneyStage } from "@/lib/api";
import { fmtDate, fmtInt } from "@/lib/format";
import { GEM_SHOP_HREF } from "@/lib/market";
import type { Journey, JourneyStage } from "@/lib/types";

const MAP_SRC = "/images/investment-roadmap-bg.webp";

/** Vị trí 5 thẻ chặng trên ảnh bản đồ (16:9, cùng tỷ lệ với khung nên `object-cover` không cắt): `x`, `y` là % theo
 *  khung, điểm neo là mép trên thẻ; `shift` là % dịch ngang theo bề rộng thẻ để thẻ ở mép không tràn khỏi bản đồ. */
const STATIONS = [
  { x: 14, y: 77, shift: "-25%" },   // đảo cuốn sách
  { x: 31, y: 58, shift: "-50%" },   // đảo máy tính
  { x: 51, y: 55, shift: "-50%" },   // bệ tên lửa
  { x: 64, y: 38, shift: "-55%" },   // đảo khiên và cán cân
  { x: 89, y: 29, shift: "-88%" },   // đảo rương kho báu
] as const;

// Biểu tượng từng chặng ở ngăn kéo và panel nhiệm vụ
const STAGE_ICONS: LucideIcon[] = [BookOpen, CandlestickChart, ScanSearch, ShieldCheck, Vault];
const LOCKED_HINT = "Hoàn thành chặng trước để mở khóa chặng này";
const STATUS_LABEL = { done: "đã hoàn thành", current: "đang thực hiện", locked: "đang khóa" } as const;

/** Chặng cho panel nhiệm vụ: chặng xong chưa nhận thưởng, rồi chặng đang làm; đi hết hành trình thì chặng cuối. */
function focusStage(data: Journey): JourneyStage {
  return data.stages.find((s) => s.claimable) ?? data.stages.find((s) => s.status === "current") ?? data.stages[data.stages.length - 1];
}

function Rewards({ stage, className }: { stage: JourneyStage; className?: string }) {
  return (
    <span className={cx("flex items-center gap-2.5 font-semibold tabular-nums", className)}>
      <span className="flex items-center gap-1"><Star aria-hidden="true" className="size-[1.1em] fill-journey-gold text-journey-gold" />+{fmtInt(stage.xp)}</span>
      <span className="flex items-center gap-1"><Gem aria-hidden="true" className="size-[1.1em] text-journey-done" />+{fmtInt(stage.gems)}</span>
      <span className="sr-only">{`Thưởng ${stage.xp} Sao kinh nghiệm và ${stage.gems} Ngọc`}</span>
    </span>
  );
}

function StatusBadge({ stage }: { stage: JourneyStage }) {
  const base = "grid size-9 flex-none place-items-center rounded-full wide:size-10";
  if (stage.status === "done")
    return <span className={cx(base, "bg-journey-done text-brand-on")}><Check aria-hidden="true" className="size-5" strokeWidth={3} /></span>;
  if (stage.status === "current")
    return <span className={cx(base, "bg-journey-gold text-brand-on")}><Play aria-hidden="true" className="ml-0.5 size-[18px] fill-current" /></span>;
  return <span className={cx(base, "bg-white/10 text-white/60")}><Lock aria-hidden="true" className="size-[18px]" /></span>;
}

/** Thẻ chặng: bấm mở ngăn kéo nhiệm vụ; chặng khóa chỉ hiện lời nhắc. Bản đồ luôn tối nên chữ dùng màu trắng cố định.
 *  Chặng đang làm có nhãn "Đang thực hiện" phía trên và vòng hào quang nhấp nháy (tắt khi người dùng giảm chuyển động). */
function StationButton({ stage, onOpen, hint, compact = false }: {
  stage: JourneyStage; onOpen: (s: JourneyStage, el: HTMLElement) => void; hint: boolean; compact?: boolean;
}) {
  const locked = stage.status === "locked";
  const current = stage.status === "current";
  return (
    <div className="relative w-max">
      {current && (
        <span className={cx("absolute bottom-full mb-1.5 rounded-full whitespace-nowrap bg-journey-gold px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-brand-on uppercase shadow-lg shadow-black/40",
          compact ? "left-12" : "left-1/2 -translate-x-1/2")}>
          Đang thực hiện
        </span>
      )}
      {current && <span aria-hidden="true" className="absolute -inset-1 rounded-2xl border-2 border-journey-gold motion-safe:animate-journey-halo" />}
      <button
        type="button"
        onClick={(e) => onOpen(stage, e.currentTarget)}
        aria-label={`Chặng ${stage.number}: ${stage.title}, ${STATUS_LABEL[stage.status]}`}
        aria-describedby={locked && hint ? `hint-${stage.id}` : undefined}
        className={cx(
          "relative flex cursor-pointer items-center gap-3 rounded-2xl border-2 bg-brand-card py-2 pr-4 pl-2 text-left text-white shadow-xl shadow-black/50 backdrop-blur-md transition duration-200 wide:py-2.5 wide:pr-5",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-journey-gold",
          stage.status === "done" && "border-journey-done/80 hover:border-journey-done",
          current && "border-journey-gold shadow-journey-gold/30 hover:-translate-y-0.5",
          locked && "border-white/20 opacity-80 saturate-50 hover:opacity-95",
        )}
      >
        <StatusBadge stage={stage} />
        <span className="flex min-w-0 flex-col gap-1">
          <span className="text-sm leading-tight font-bold whitespace-nowrap wide:text-base">{stage.number}. {stage.title}</span>
          <Rewards stage={stage} className="text-xs text-white/90 wide:text-sm" />
        </span>
      </button>
      {locked && hint && (
        <span id={`hint-${stage.id}`} role="status"
          className={cx("absolute top-full z-20 mt-2 w-max max-w-60 rounded-lg border border-white/15 bg-brand-card px-3 py-1.5 text-xs text-white shadow-lg backdrop-blur-md",
            compact ? "left-0" : "left-1/2 -translate-x-1/2 text-center")}>
          {LOCKED_HINT}
        </span>
      )}
    </div>
  );
}

/** Góc phải: tiến độ tổng, Sao kinh nghiệm, Ngọc (nút tới cửa hàng Ngọc). */
function Stats({ data }: { data: Journey }) {
  const total = data.stages.length;
  const done = data.stages.filter((s) => s.status === "done").length;
  const pill = "flex h-10 items-center gap-1.5 rounded-full border bg-brand-card px-3.5 text-sm font-semibold text-white tabular-nums backdrop-blur-md";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className={cx(pill, "border-white/15 gap-2.5")}>
        <span className="whitespace-nowrap">Hoàn thành: {fmtInt(done)}/{fmtInt(total)} chặng</span>
        <span className="h-1.5 w-16 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-label="Số chặng đã hoàn thành"
          aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
          <span className="block h-full rounded-full bg-journey-done transition-[width] duration-500" style={{ width: `${(done / total) * 100}%` }} />
        </span>
      </div>
      <span className={cx(pill, "border-journey-gold/40")} title="Sao kinh nghiệm đã nhận">
        <Star aria-hidden="true" className="size-4 fill-journey-gold text-journey-gold" />{fmtInt(data.xp)}<span className="text-xs font-medium text-white/70">XP</span>
      </span>
      <Link href={GEM_SHOP_HREF} title="Cửa hàng Ngọc"
        className={cx(pill, "border-journey-done/40 transition hover:-translate-y-0.5 hover:border-journey-done hover:bg-journey-done/20 hover:shadow-lg hover:shadow-journey-done/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-journey-done")}>
        <Gem aria-hidden="true" className="size-4 text-journey-done" />{fmtInt(data.gems)}<span className="text-xs font-medium text-white/70">Ngọc</span>
        <ArrowRight aria-hidden="true" className="size-3.5 text-white/60" />
        <span className="sr-only">, mở cửa hàng Ngọc</span>
      </Link>
    </div>
  );
}

function Title() {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-3">
        <FinMamLogo size="sm" showText={false} />
        <h1 className="m-0 text-xl leading-tight font-bold text-white drop-shadow-lg sm:text-2xl wide:text-3xl">
          Hành trình đầu tư
          <span className="block text-journey-done">Xây nền tảng vững chắc</span>
        </h1>
      </div>
      <p className="m-0 text-xs text-white/80 italic drop-shadow sm:text-sm">Học – Thực hành – Phân tích – Quản trị – Kỷ luật</p>
    </div>
  );
}

function MissionRow({ m, claimed, showLink, compact = false }: { m: JourneyStage["missions"][number]; claimed: boolean; showLink: boolean; compact?: boolean }) {
  const done = m.done || claimed;
  return (
    <li className={cx("flex items-start rounded-xl border", compact ? "gap-2.5 px-2.5 py-1.5" : "gap-3 px-3 py-2.5", done ? "border-journey-done/30 bg-journey-done/5" : "border-white/10 bg-white/5")}>
      {done
        ? <CircleCheck aria-hidden="true" className={cx("flex-none text-journey-done", compact ? "size-4" : "mt-0.5 size-5")} />
        : <Circle aria-hidden="true" className={cx("flex-none text-white/40", compact ? "size-4" : "mt-0.5 size-5")} />}
      <div className={cx("flex min-w-0 flex-1 flex-col", compact ? "gap-0.5" : "gap-1")}>
        <span className={cx("leading-snug", compact ? "text-xs" : "text-sm", done ? "text-white/70" : "text-white")}>
          {m.title}<span className="sr-only">{done ? " (đã xong)" : " (chưa xong)"}</span>
        </span>
        {!claimed && m.target > 1 && (
          <span className="flex items-center gap-2">
            <span className={cx("flex-1 overflow-hidden rounded-full bg-white/10", compact ? "h-1" : "h-1.5")}>
              <span className="block h-full rounded-full bg-journey-done" style={{ width: `${(m.count / m.target) * 100}%` }} />
            </span>
            <span className={cx("text-white/60 tabular-nums", compact ? "text-[11px]" : "text-xs")}>{fmtInt(m.count)}/{fmtInt(m.target)}</span>
          </span>
        )}
        {showLink && !done && (
          <Link href={m.href} className="w-fit text-xs font-semibold text-journey-gold underline-offset-2 hover:underline">{m.action}</Link>
        )}
      </div>
    </li>
  );
}

/** Nút cuối của panel và ngăn kéo: Nhận thưởng, Đã nhận thưởng, hoặc đi tới nhiệm vụ đầu tiên chưa xong
 *  ("Bắt đầu ngay" khi chưa làm nhiệm vụ nào, "Tiếp tục nhiệm vụ" khi đã làm một phần). */
function StageAction({ stage, onClaim, claiming, compact = false }: { stage: JourneyStage; onClaim: () => void; claiming: boolean; compact?: boolean }) {
  const next = stage.missions.find((m) => !m.done);
  const h = compact ? "h-10 shrink-0" : "h-11";
  if (stage.claimable)
    return (
      <button type="button" onClick={onClaim} disabled={claiming}
        className={cx(h, "w-full cursor-pointer rounded-xl bg-journey-gold px-4 text-sm font-bold text-brand-on transition hover:brightness-110 disabled:cursor-progress disabled:opacity-60")}>
        {claiming ? "Đang nhận…" : `Nhận thưởng +${fmtInt(stage.xp)} XP, +${fmtInt(stage.gems)} Ngọc`}
      </button>
    );
  if (stage.claimed)
    return (
      <p className={cx(h, "m-0 flex items-center justify-center gap-2 rounded-xl border border-journey-done/40 text-sm font-semibold text-journey-done")}>
        <Check aria-hidden="true" className="size-4" strokeWidth={3} />Đã nhận thưởng{stage.claimed_at ? ` ngày ${fmtDate(stage.claimed_at)}` : ""}
      </p>
    );
  if (!next || stage.status === "locked") return null;
  return (
    <Link href={next.href}
      className={cx(h, "flex items-center justify-center gap-2 rounded-xl bg-journey-done px-4 text-sm font-bold text-brand-on transition hover:brightness-110")}>
      {stage.done_count === 0 ? "Bắt đầu ngay" : "Tiếp tục nhiệm vụ"} <ArrowRight aria-hidden="true" className="size-4" />
    </Link>
  );
}

/** Panel nhiệm vụ mở sẵn: kính mờ, nhiệm vụ của chặng đang làm và nút hành động ngay. Cao tối đa 340px: danh sách
 *  nhiệm vụ co lại (cuộn trong panel nếu thiếu chỗ), nút hành động luôn hiện trọn. */
function QuestPanel({ stage, onClaim, claiming, error, onDetails, className }: {
  stage: JourneyStage; onClaim: () => void; claiming: boolean; error: string | null; onDetails: (el: HTMLElement) => void; className?: string;
}) {
  const Icon = STAGE_ICONS[stage.number - 1];
  return (
    <section aria-labelledby={`quest-${stage.id}`}
      className={cx("flex max-h-[340px] flex-col gap-2 rounded-2xl border border-journey-done/30 bg-brand-bg/85 p-3 text-white shadow-2xl shadow-black/50 backdrop-blur-md", className)}>
      <div className="flex shrink-0 items-center gap-3">
        <span className="grid size-9 flex-none place-items-center rounded-xl border border-journey-done/30 bg-journey-done/10 text-journey-done">
          <Icon aria-hidden="true" className="size-5" strokeWidth={1.8} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="m-0 truncate text-[11px] font-semibold tracking-wide text-journey-gold uppercase">Nhiệm vụ hiện tại · Chặng {stage.number}</p>
          <h2 id={`quest-${stage.id}`} className="m-0 truncate text-base leading-snug font-bold">{stage.title}</h2>
        </div>
        <button type="button" onClick={(e) => onDetails(e.currentTarget)}
          className="flex-none cursor-pointer text-xs font-medium text-white/70 underline-offset-2 hover:text-white hover:underline">
          Chi tiết<span className="sr-only"> chặng {stage.title}</span>
        </button>
      </div>
      <ul className="m-0 flex min-h-0 list-none flex-col gap-1.5 overflow-y-auto p-0">
        {stage.missions.map((m) => <MissionRow key={m.id} m={m} claimed={stage.claimed} showLink={false} compact />)}
      </ul>
      {error && <p className="m-0 shrink-0 text-xs text-neg" role="alert">{error}</p>}
      <StageAction stage={stage} onClaim={onClaim} claiming={claiming} compact />
    </section>
  );
}

/** Ngăn kéo bên phải: mục tiêu, phần thưởng, nhiệm vụ con có link tới tính năng, nút Tiếp tục hoặc Nhận thưởng. */
function StageDrawer({ stage, onClose, onClaim, claiming, error }: {
  stage: JourneyStage; onClose: () => void; onClaim: () => void; claiming: boolean; error: string | null;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const Icon = STAGE_ICONS[stage.number - 1];
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button type="button" aria-label="Đóng" tabIndex={-1} onClick={onClose} className="absolute inset-0 cursor-default bg-black/50 backdrop-blur-sm" />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="journey-drawer-title"
        className="relative flex h-full w-[min(26rem,100vw)] flex-col gap-5 overflow-y-auto border-l border-journey-done/30 bg-brand-bg/95 p-5 text-white shadow-2xl backdrop-blur-md sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid size-11 flex-none place-items-center rounded-xl border border-journey-done/30 bg-journey-done/10 text-journey-done">
              <Icon aria-hidden="true" className="size-6" strokeWidth={1.8} />
            </span>
            <div>
              <p className="m-0 text-xs font-semibold tracking-wide text-white/60 uppercase">Chặng {stage.number} · {STATUS_LABEL[stage.status]}</p>
              <h2 id="journey-drawer-title" className="m-0 text-lg leading-snug font-bold">{stage.title}</h2>
            </div>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Đóng chi tiết chặng"
            className="grid size-9 flex-none cursor-pointer place-items-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white">
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>
        <p className="m-0 text-sm leading-relaxed text-white/80">{stage.goal}</p>
        <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-3">
          <span className="text-sm text-white/70">Phần thưởng</span>
          <Rewards stage={stage} className="text-sm" />
        </div>
        <div className="flex flex-col gap-2">
          <h3 className="m-0 flex items-center justify-between text-sm font-semibold">
            Nhiệm vụ
            <span className="text-xs font-medium text-white/60 tabular-nums">{fmtInt(stage.done_count)}/{fmtInt(stage.missions.length)} xong</span>
          </h3>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {stage.missions.map((m) => <MissionRow key={m.id} m={m} claimed={stage.claimed} showLink={stage.status !== "locked"} />)}
          </ul>
        </div>
        <div className="mt-auto flex flex-col gap-2">
          <p className="m-0 min-h-5 text-sm text-neg" role="alert">{error ?? ""}</p>
          <StageAction stage={stage} onClaim={onClaim} claiming={claiming} />
          <p className="m-0 text-center text-xs leading-relaxed text-white/50">
            Sao và Ngọc ghi nhận quá trình học và thực hành, không đổi ra tiền và không phải lời khuyên đầu tư.
          </p>
        </div>
      </section>
    </div>
  );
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
      const footer = content.querySelector(":scope > footer");
      const below = parseFloat(cs.paddingBottom) + (footer ? footer.getBoundingClientRect().height + parseFloat(cs.rowGap || "0") : 0);
      const top = el.getBoundingClientRect().top + window.scrollY;
      el.style.setProperty("--journey-h", `${Math.max(420, Math.floor(window.innerHeight - top - below))}px`);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(content);
    window.addEventListener("resize", fit);
    return () => { ro.disconnect(); window.removeEventListener("resize", fit); };
  }, [ref]);
}

/** /hanh-trinh (#95): bản đồ kho báu 5 chặng (từ 768px), danh sách dọc trên điện thoại, panel nhiệm vụ mở sẵn
 *  (nổi góc dưới phải bản đồ từ 1024px, dưới bản đồ khi hẹp hơn), ngăn kéo chi tiết từng chặng.
 *  Từ 1024px trang vừa một màn hình: bản đồ giữ đúng 16:9 (để 5 thẻ chặng theo % luôn nằm trên 5 đảo), cỡ lớn nhất
 *  vừa cả bề ngang lẫn chiều cao còn lại (đơn vị container cqw, cqh), nằm giữa. */
export function JourneyView({ initial }: { initial: Journey }) {
  const [data, setData] = useState(initial);
  const [openId, setOpenId] = useState<string | null>(null);
  const [hintId, setHintId] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const toastSeq = useRef(0);   // id mới cho mỗi thông báo để Toast hiện lại
  const root = useRef<HTMLDivElement>(null);
  useFitViewport(root);
  const open = data.stages.find((s) => s.id === openId) ?? null;
  const focus = focusStage(data);

  useEffect(() => {
    if (!hintId) return;
    const t = setTimeout(() => setHintId(null), 2500);
    return () => clearTimeout(t);
  }, [hintId]);

  const openStage = useCallback((s: JourneyStage, el: HTMLElement) => {
    if (s.status === "locked") { setHintId(s.id); return; }
    opener.current = el;
    setError(null);
    setOpenId(s.id);
  }, []);
  const onClose = useCallback(() => {
    setOpenId(null);
    opener.current?.focus();
  }, []);
  const claim = async (stage: JourneyStage) => {
    setClaiming(true);
    setError(null);
    try {
      setData(await claimJourneyStage(stage.id));
      setToast({ id: ++toastSeq.current, text: `Đã nhận +${fmtInt(stage.xp)} Sao kinh nghiệm và +${fmtInt(stage.gems)} Ngọc ở chặng ${stage.title}.` });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không nhận được thưởng. Thử lại sau.");
    } finally {
      setClaiming(false);
    }
  };
  const quest = (className: string) => (
    <QuestPanel stage={focus} onClaim={() => claim(focus)} claiming={claiming} error={open ? null : error}
      onDetails={(el) => openStage(focus, el)} className={className} />
  );

  return (
    // Giá trị đầu (trước khi đo) ứng với dock bên trái: 100dvh − lề trên 24 − lề dưới 32 − footer 45 − khoảng cách 20
    <div ref={root} className="flex flex-col gap-4 [--journey-h:calc(100dvh-121px)] sm:gap-5 lg:h-(--journey-h) lg:overflow-hidden">
      {/* Từ 768px: bản đồ 16:9, tiêu đề, tiến độ và phần thưởng nổi trên bản đồ. Từ 1024px khung ngoài là container
          theo cả hai chiều để bản đồ tính cỡ theo chỗ còn lại */}
      <div className="max-md:hidden lg:min-h-0 lg:flex-1 lg:[container-type:size]">
      <div className="relative mx-auto aspect-video w-full overflow-hidden rounded-2xl border border-white/10 bg-brand-bg shadow-2xl shadow-black/40 lg:w-[min(100cqw,calc(100cqh*16/9))]">
        <Image src={MAP_SRC} alt="" fill priority sizes="(min-width: 1280px) 80vw, 100vw" className="object-cover" />
        {/* Dải tối ở mép trên để chữ tiêu đề, tiến độ đọc rõ trên ảnh */}
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[28%] bg-linear-to-b from-brand-bg/85 to-transparent" />
        <div className="absolute top-[3%] left-[2.5%] z-10 max-w-[45%]"><Title /></div>
        <div className="absolute top-[3.5%] right-[2%] z-10 max-w-[52%]"><Stats data={data} /></div>
        {data.stages.map((s, i) => {
          const p = STATIONS[i];
          return (
            <div key={s.id} className={cx("absolute", hintId === s.id ? "z-30" : s.status === "current" ? "z-20" : "z-10")}
              style={{ left: `${p.x}%`, top: `${p.y}%`, transform: `translateX(${p.shift})` }}>
              <StationButton stage={s} onOpen={openStage} hint={hintId === s.id} />
            </div>
          );
        })}
        {quest("absolute right-6 bottom-5 z-30 w-[clamp(16rem,26%,20rem)] max-lg:hidden")}
      </div>
      </div>

      {/* Điện thoại: tiêu đề, tiến độ, danh sách dọc 5 chặng nối bằng nét đứt */}
      <div className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-brand-bg p-4 md:hidden">
        <Title />
        <Stats data={data} />
        <ol className="relative m-0 flex list-none flex-col gap-6 p-0 pt-4">
          <span aria-hidden="true" className="absolute top-6 bottom-6 left-[19px] border-l-2 border-dashed border-journey-gold/50" />
          {data.stages.map((s) => (
            <li key={s.id} className="relative">
              <StationButton stage={s} onOpen={openStage} hint={hintId === s.id} compact />
            </li>
          ))}
        </ol>
      </div>

      {/* Dưới 1024px panel nhiệm vụ nằm dưới bản đồ; trang cuộn bình thường */}
      {quest("lg:hidden")}

      <p className="m-0 text-xs text-muted lg:hidden">
        Hoàn thành nhiệm vụ của từng chặng để mở chặng tiếp theo. Sao kinh nghiệm và Ngọc chỉ ghi nhận quá trình, chưa đổi được ra tiền hay gói dịch vụ.
      </p>
      {open && <StageDrawer stage={open} onClose={onClose} onClaim={() => claim(open)} claiming={claiming} error={error} />}
      <Toast toast={toast} />
    </div>
  );
}
