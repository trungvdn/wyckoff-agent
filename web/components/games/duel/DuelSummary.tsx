"use client";

// Tổng kết trận Đấu Trường Nến Mù (#103), cùng kiểu màn tổng kết với Thám Tử Báo Cáo Tài Chính: biểu tượng, CHIẾN THẮNG /
// HÒA / THẤT BẠI (hoặc ĐÃ GHI KẾT QUẢ khi đối thủ phòng chưa đấu), câu giải thích bằng số (lợi nhuận hai bên, chênh lệch,
// ngưỡng hòa, đã trừ phí thuế, tự tất toán), ba chỉ số đếm dần, bảng đối chiếu, hồ sơ biểu đồ vừa đấu (mã, khoảng ngày,
// sự kiện engine ghi nhận) và biểu đồ cả trận; hành động Trận mới, Đấu lại biểu đồ này (không cộng Hạt Mầm), Đổi đối
// thủ. Pháo giấy một đợt khi thắng; giảm chuyển động thì không bắn.
import { ArrowRight, ChevronRight, Crown, FolderOpen, GraduationCap, Handshake, Hourglass, LoaderCircle, RotateCcw, ShieldX, Sprout, Swords, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { pnlTone } from "@/components/paper/labels";
import { fmtBoardPrice, fmtDate, fmtDec2, fmtInt, fmtMoney, fmtPct, fmtPct2, fmtWeight } from "@/lib/format";
import { bestTrade, costsOf, round2, SEEDS, type DuelArena, type DuelFill, type Outcome } from "@/lib/games/duel";
import { useCountUp } from "@/lib/games/useCountUp";
import { GAMES_HREF } from "@/lib/market";
import { drawText } from "./DuelLobby";

const CONFETTI = ["--color-confetti-gold", "--color-confetti-amber", "--color-confetti-teal", "--color-confetti-silver"];

const BANNER: Record<Outcome | "pending", { title: string; ring: string; text: string; glow: string; icon: typeof Crown; note: string }> = {
  win: { title: "CHIẾN THẮNG", ring: "border-pos-dim bg-pos-soft text-pos", text: "text-pos", glow: "bg-pos/10", icon: Crown, note: "" },
  draw: { title: "HÒA", ring: "border-line-strong bg-raised text-ref", text: "text-ref", glow: "bg-game-accent/10", icon: Handshake, note: "" },
  pending: { title: "ĐÃ GHI KẾT QUẢ", ring: "border-line-strong bg-raised text-game-accent", text: "text-game-accent", glow: "bg-game-accent/10", icon: Hourglass, note: "Đối thủ chưa đấu phòng này. Bạn nhận thông báo thắng thua khi họ đấu xong." },
  lose: { title: "THẤT BẠI", ring: "border-neg-dim bg-neg-soft text-neg", text: "text-neg", glow: "bg-neg/10", icon: ShieldX, note: "Đối thủ giữ tài sản cao hơn. Xem lại điểm vào, ra của bạn trên biểu đồ bên dưới." },
};

type SideStats = { nav: number; pct: number; fills: DuelFill[] };

export function DuelSummary({ scenario, foeName, outcome, me, foe, seeds, newBest, counted, replay, chart, challenge, onNewMatch, onRematch, onChangeBot, changeLabel = "Đấu đối thủ khác", newLoading = false, receipt }: {
  scenario: DuelArena;
  foeName: string;
  outcome: Outcome | "pending";
  me: SideStats;
  foe: SideStats;
  /** Tổng Hạt Mầm sau trận */
  /** Tổng Hạt Mầm trong ví chung */
  seeds: number;
  /** Dòng xác nhận Hạt Mầm đã vào ví chung */
  receipt?: React.ReactNode;
  newBest: boolean;
  /** Trận được cộng Hạt Mầm, tính thành tích (không phải đấu lại, không chờ đối thủ) */
  counted: boolean;
  /** Đấu lại biểu đồ đã chơi */
  replay: boolean;
  /** Biểu đồ cả trận với lệnh hai bên */
  chart: ReactNode;
  /** Thẻ thách đấu bạn bè (tạo phòng sau trận với bot, bảng kết quả phòng sau trận với bạn) */
  challenge?: ReactNode;
  /** Trận mới trên biểu đồ chưa chơi; không có khi đấu phòng */
  onNewMatch?: () => void;
  /** Đấu lại đúng biểu đồ này; không có khi đấu phòng của bạn bè (mỗi người một lượt) */
  onRematch?: () => void;
  onChangeBot: () => void;
  changeLabel?: string;
  /** Đang tải biểu đồ cho Trận mới */
  newLoading?: boolean;
}) {
  const b = BANNER[outcome];
  const Icon = b.icon;
  const mePct = round2(me.pct);
  const foePct = round2(foe.pct);
  const shownMe = useCountUp(mePct, 900, 250);
  const shownFoe = useCountUp(foePct, 900, 250);
  const pending = outcome === "pending";
  const gained = pending || !counted ? 0 : SEEDS[outcome];
  const shownSeeds = useCountUp(gained, 800, 400);
  const diff = round2(mePct - foePct);
  const settle = me.fills.find((f) => f.side === "SETTLE");
  const rules = scenario.rules;
  const lastBar = scenario.bars.length;

  useEffect(() => {
    if (outcome !== "win" && !newBest) return;
    let stopped = false;
    let reset: (() => void) | undefined;
    const timer = window.setTimeout(async () => {
      const { default: confetti } = await import("canvas-confetti");
      if (stopped) return;
      reset = () => confetti.reset();
      const css = getComputedStyle(document.documentElement);
      confetti({ particleCount: outcome === "win" ? 80 : 45, spread: 70, startVelocity: 32, gravity: 1.1, scalar: 0.85, ticks: 200,
        origin: { x: 0.5, y: 0.3 }, colors: CONFETTI.map((t) => css.getPropertyValue(t).trim()).filter(Boolean),
        disableForReducedMotion: true, zIndex: 60 });
    }, 450);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      reset?.();
    };
  }, [outcome, newBest]);

  const real = scenario.source === "real" && !!scenario.symbol;
  return (
    <section aria-labelledby="duel-result" className="game-card relative mx-auto flex w-full max-w-[1040px] animate-game-rise flex-col overflow-hidden rounded-2xl border border-transparent">
      <div aria-hidden className={cx("pointer-events-none absolute -top-28 left-1/2 size-80 -translate-x-1/2 rounded-full blur-3xl", b.glow)} />
      <div className="relative flex flex-col items-center gap-2 px-4 pt-6 pb-5 text-center sm:px-8">
        <span className={cx("grid size-14 animate-game-pop place-items-center rounded-full border", b.ring)}>
          <Icon className="size-7" aria-hidden />
        </span>
        <p className="m-0 text-xs font-semibold tracking-widest text-muted uppercase">Kết quả trận · đối thủ {foeName}</p>
        <h1 id="duel-result" className={cx("m-0 text-[32px] font-black tracking-widest sm:text-[44px]", b.text)}>{b.title}</h1>
        {!pending && (
          <p className="m-0 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 font-mono text-base font-bold tabular-nums sm:text-xl" aria-hidden>
            <span className={pnlTone(mePct)}>Bạn {fmtPct2(mePct)}</span>
            <span className="text-xs font-semibold text-faint">VS</span>
            <span className={pnlTone(foePct)}>{foeName} {fmtPct2(foePct)}</span>
          </p>
        )}
        <p className="m-0 max-w-lg text-sm text-fg-2">
          {pending ? b.note
            : outcome === "draw" ? `Bạn ${fmtPct2(mePct)}, ${foeName} ${fmtPct2(foePct)}. ${drawText()}.`
              : `Bạn ${fmtPct2(mePct)}, ${foeName} ${fmtPct2(foePct)}: ${outcome === "win" ? "bạn hơn" : "kém"} ${fmtDec2(Math.abs(diff))} điểm %.`}
          {newBest && " Kỷ lục lợi nhuận mới của bạn!"}
        </p>
        <p className="m-0 max-w-lg text-xs text-muted">
          Tài sản cuối đã trừ phí {fmtWeight(rules.feePct)} mỗi chiều và thuế bán {fmtWeight(rules.sellTaxPct)}.
          {settle ? ` Cổ phiếu còn giữ tự bán ở giá đóng cửa nến ${lastBar}: ${fmtBoardPrice(settle.price)}.` : ""}
          {replay ? " Đấu lại biểu đồ đã chơi nên không cộng Hạt Mầm." : ""}
        </p>

        <dl className="m-0 mt-3 grid w-full max-w-lg grid-cols-3 gap-2">
          <Stat label="Lợi nhuận của bạn" value={fmtPct2(round2(shownMe))} tone={pnlTone(mePct)} />
          <Stat label={`Lợi nhuận ${foeName}`} value={pending ? "?" : fmtPct2(round2(shownFoe))} tone={pending ? "text-muted" : pnlTone(foePct)} />
          <Stat
            label={`Hạt Mầm · tổng ${fmtInt(seeds)}`} value={pending ? "Chờ" : `+${fmtInt(Math.round(shownSeeds))}`} tone={gained ? "text-medal-gold" : "text-muted"}
            icon={<Sprout className="size-4 text-medal-gold" aria-hidden />}
          />
        </dl>
        {receipt}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <Link href={GAMES_HREF} className="inline-flex h-11 items-center px-3 text-sm font-semibold text-fg-2 hover:text-fg">Trò chơi khác</Link>
          <Button variant={onNewMatch ? "ghost" : "primary"} autoFocus={!onNewMatch} onClick={onChangeBot} className="inline-flex items-center gap-2"><Users className="size-4" aria-hidden />{changeLabel}</Button>
          {onRematch && (
            <Button variant="ghost" onClick={onRematch} className="inline-flex items-center gap-2" title="Đã biết trước diễn biến nên không cộng Hạt Mầm">
              <RotateCcw className="size-4" aria-hidden />Đấu lại trận này
            </Button>
          )}
          {onNewMatch && (
            <Button autoFocus onClick={onNewMatch} disabled={newLoading} aria-busy={newLoading} className="inline-flex items-center gap-2">
              {newLoading ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Swords className="size-4" aria-hidden />}Trận mới <ArrowRight className="size-4" aria-hidden />
            </Button>
          )}
        </div>
      </div>

      <div className="relative flex flex-col border-t border-line">
        <Fold title="Nhận xét và đối chiếu hai bên" hint="huấn luyện viên, bảng chỉ số, hồ sơ biểu đồ">
      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <div className="flex flex-col gap-3 lg:col-span-2">
          <div className="flex items-start gap-3 rounded-xl border border-game-duel/30 bg-game-duel/5 p-3.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-game-duel/40 bg-game-duel/10 text-game-duel"><GraduationCap className="size-5" aria-hidden /></span>
            <div className="min-w-0">
              <h2 className="m-0 text-sm font-bold text-fg">Nhận xét của huấn luyện viên</h2>
              <ul className="m-0 mt-1.5 flex list-none flex-col gap-1 p-0 text-[13px] leading-relaxed text-fg-2">
                {coachNotes(me, foe, foeName, pending, scenario).map((t) => <li key={t} className="flex gap-2"><span aria-hidden className="text-game-duel">▸</span>{t}</li>)}
              </ul>
            </div>
          </div>
        </div>
        <div>
          <h2 className="m-0 mb-2 text-sm font-semibold text-fg">Đối chiếu hai bên</h2>
          <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <table className="w-full min-w-[400px] border-separate border-spacing-y-1 text-[13px]">
              <thead>
                <tr className="text-xs text-muted">
                  <th scope="col" className="px-3 py-1 text-left font-medium"><span className="sr-only">Chỉ số</span></th>
                  <th scope="col" className="px-3 py-1 text-right font-semibold text-pos">Bạn</th>
                  <th scope="col" className="px-3 py-1 text-right font-semibold text-game-accent">{foeName}</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                <Row label="Tài sản cuối" a={fmtMoney(me.nav)} b={pending ? "—" : fmtMoney(foe.nav)} lead={pending ? null : me.nav === foe.nav ? null : me.nav > foe.nav ? "a" : "b"} />
                <Row label="Lệnh đã dùng" a={uses(me.fills)} b={pending ? "—" : uses(foe.fills)} />
                <Row label="Phí và thuế đã trả" a={fmtMoney(costsOf(me.fills))} b={pending ? "—" : fmtMoney(costsOf(foe.fills))} lead={pending || costsOf(me.fills) === costsOf(foe.fills) ? null : costsOf(me.fills) < costsOf(foe.fills) ? "a" : "b"} />
                <Row label="Pha xử lý đỉnh nhất" a={best(me.fills)} b={pending ? "—" : best(foe.fills)} />
              </tbody>
            </table>
          </div>
        </div>

        <div className="flex flex-col gap-2 rounded-xl border border-line bg-linear-to-b from-raised to-sunken p-3.5">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-game-duel/40 bg-game-duel/10 text-game-duel">
              <FolderOpen className="size-5" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="m-0 font-mono text-xs font-semibold tracking-wider text-game-duel">BIỂU ĐỒ VỪA ĐẤU</p>
              <p className="m-0 text-base font-bold text-fg">
                {real ? <>{scenario.symbol} <span className="text-sm font-medium text-fg-2">· {fmtDate(scenario.startDate)} – {fmtDate(scenario.endDate)}</span></> : "Mã mô phỏng"}
              </p>
            </div>
          </div>
          <p className="m-0 text-[13px] leading-relaxed text-fg-2">
            <b className="text-fg">{scenario.patternName}</b>{scenario.patternNote && <>: {scenario.patternNote}</>}
          </p>
          <p className="m-0 text-[13px] text-fg-2">
            Giá {rules.runBars} nến chạy <b className={cx("font-mono tabular-nums", pnlTone(scenario.runChangePct))}>{fmtPct(scenario.runChangePct)}</b>
            {scenario.phaseEnd && <> · cuối đoạn ở <b className="text-fg">{scenario.phaseEnd}</b></>}
          </p>
          {scenario.events.length > 0 ? (
            <div className="flex flex-col gap-1">
              <p className="m-0 text-xs text-muted">Engine Wyckoff ghi nhận trong đoạn:</p>
              <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
                {scenario.events.map((e) => (
                  <li key={`${e.kind}-${e.i}`} className="rounded-full border border-event/40 bg-event-soft px-2 py-0.5 text-xs text-event tabular-nums">
                    {e.kind} · nến {e.i + 1}
                  </li>
                ))}
              </ul>
            </div>
          ) : real ? <p className="m-0 text-xs text-muted">Engine không ghi nhận sự kiện Wyckoff nào trong đoạn này.</p> : null}
        </div>
      </div>
        </Fold>
        <Fold title="Diễn biến toàn trận" hint={`${lastBar} nến, lệnh hai bên`} lazy>
      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="m-0 text-sm font-semibold text-fg">Diễn biến toàn trận · {lastBar} nến, lệnh của hai bên</h2>
          <span className="flex items-center gap-3 text-xs text-muted">
            <span className="inline-flex items-center gap-1"><span aria-hidden className="text-pos">▲</span>Bạn</span>
            <span className="inline-flex items-center gap-1"><span aria-hidden className="text-game-duel">▲</span>{foeName}</span>
          </span>
        </div>
        <div className="h-[clamp(240px,45dvh,420px)] overflow-hidden rounded-lg border border-line bg-sunken px-1 pt-1">{chart}</div>
        <p className="m-0 mt-2 text-xs text-muted">Giá đã điều chỉnh, dữ liệu quá khứ để luyện phản xạ, không phải khuyến nghị mua bán.</p>
      </div>
        </Fold>
        {challenge && (
          <Fold title="Thách đấu bạn bè" hint="mở phòng cho trận này">
            {challenge}
          </Fold>
        )}
      </div>
    </section>
  );
}

function Stat({ label, value, icon, tone }: { label: string; value: string; icon?: ReactNode; tone?: string }) {
  return (
    <div className="flex flex-col items-center gap-0.5 rounded-lg border border-line bg-raised px-2 py-2.5">
      <dt className="text-center text-xs leading-tight text-muted">{label}</dt>
      <dd className={cx("m-0 flex items-center gap-1 font-mono text-lg font-bold tabular-nums sm:text-xl", tone ?? "text-fg")}>{icon}{value}</dd>
    </div>
  );
}

/** `lead`: bên hơn ở chỉ số này (chấm nhỏ ở ô tương ứng) */
function Row({ label, a, b, lead = null }: { label: string; a: string; b: string; lead?: "a" | "b" | null }) {
  const dot = <span aria-hidden className="mr-1.5 inline-block size-1.5 rounded-full bg-medal-gold align-middle" />;
  return (
    <tr className="bg-sunken">
      <th scope="row" className="rounded-l-lg px-3 py-2 text-left font-normal text-muted">{label}</th>
      <td className="px-3 py-2 text-right font-semibold text-fg">{lead === "a" && dot}{a}{lead === "a" && <span className="sr-only"> (tốt hơn)</span>}</td>
      <td className="rounded-r-lg px-3 py-2 text-right font-semibold text-fg">{lead === "b" && dot}{b}{lead === "b" && <span className="sr-only"> (tốt hơn)</span>}</td>
    </tr>
  );
}

/** Nhận xét tất định từ nhật ký lệnh của hai bên: mô tả, không khuyến nghị. */
function coachNotes(me: SideStats, foe: SideStats, foeName: string, pending: boolean, s: DuelArena): string[] {
  const notes: string[] = [];
  const lead = s.rules.leadBars;
  const mine = me.fills.filter((f) => f.side === "BUY");
  const entry = mine[0];
  if (!entry) notes.push("Bạn không vào lệnh nào: giữ 100% tiền mặt nên không chịu phí, thuế nhưng cũng bỏ qua diễn biến giá.");
  else notes.push(`Bạn vào lệnh đầu ở nến ${entry.i + 1} (${fmtBoardPrice(entry.price)}), ${entry.i - lead + 1 <= 5 ? "ngay sau khi nến chạy" : `sau ${entry.i - lead + 1} nến chạy`}.`);
  const t = bestTrade(me.fills);
  if (t) notes.push(`Pha tốt nhất của bạn: ${fmtBoardPrice(t.buy.price)} → ${fmtBoardPrice(t.sell.price)} (${fmtPct2(round2(t.pct))}).`);
  const trades = me.fills.filter((f) => f.side !== "BUY").length;
  if (me.fills.length > 0 && costsOf(me.fills) > 0) notes.push(`Bạn trả ${fmtMoney(costsOf(me.fills))} phí, thuế cho ${trades} lệnh ra (${fmtPct2(round2((costsOf(me.fills) / s.rules.capitalVnd) * 100))} vốn).`);
  if (!pending) {
    const f = foe.fills.find((x) => x.side === "BUY");
    if (f && entry) notes.push(f.i < entry.i ? `${foeName} vào sớm hơn bạn ${entry.i - f.i} nến (nến ${f.i + 1}).` : f.i > entry.i ? `Bạn vào sớm hơn ${foeName} ${f.i - entry.i} nến.` : `Cả hai vào lệnh cùng nến ${f.i + 1}.`);
    else if (f) notes.push(`${foeName} vào lệnh ở nến ${f.i + 1}, bạn thì đứng ngoài.`);
  }
  return notes;
}

function uses(fills: DuelFill[]) {
  const buys = fills.filter((f) => f.side === "BUY").length;
  const sells = fills.filter((f) => f.side === "SELL").length;
  return `${buys} Mua · ${sells} Bán`;
}

function best(fills: DuelFill[]) {
  const t = bestTrade(fills);
  if (!t) return "—";
  return `${fmtBoardPrice(t.buy.price)} → ${fmtBoardPrice(t.sell.price)} (${fmtPct2(round2(t.pct))})`;
}

/** Khối thu gọn: tiêu đề một dòng, bấm để mở; `lazy` chỉ dựng nội dung khi đã mở (biểu đồ cần khung có kích thước). */
function Fold({ title, hint, lazy = false, children }: { title: string; hint?: string; lazy?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)} className="group border-b border-line last:border-b-0">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-semibold text-fg hover:bg-raised/60 sm:px-8 [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-4 shrink-0 text-muted transition-transform group-open:rotate-90 motion-reduce:transition-none" aria-hidden />
        {title}
        {hint && <span className="hidden truncate text-xs font-normal text-muted sm:inline">· {hint}</span>}
      </summary>
      <div className="px-4 pt-1 pb-4 sm:px-8">{(!lazy || open) && children}</div>
    </details>
  );
}
