"use client";

// Sảnh chờ của Đấu Trường Nến Mù (#103), cùng bố cục với Thám Tử Báo Cáo Tài Chính: cột chính có tên, ba thông số trận
// (lấy từ luật server trả), luật chấm, chọn đối thủ, nút Vào trận và Hạt Mầm; cột phụ có cách chơi, quy tắc của đối thủ
// đang chọn, thành tích, thẻ Thách đấu bạn bè (ô nhập mã phòng) và ghi chú. Hạt Mầm chỉ lưu trên trình duyệt.
import { ArrowRight, Bot, Clock3, Coins, Crown, LoaderCircle, Repeat, Sprout, Star, Swords, Trophy, UserRound } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtInt, fmtMoney, fmtPct2, fmtWeight } from "@/lib/format";
import { BOT_ORDER, BOTS, SEEDS, type BotId, type DuelRecord, type DuelRules } from "@/lib/games/duel";
import { JoinRoomCard } from "./DuelRoom";

const STEPS = [
  "Đọc 20 nến đầu của một mã ẩn tên, rồi 60 nến tiếp theo chạy ra, mỗi giây một nến.",
  "Bấm MUA ALL-IN (B) hoặc BÁN HẾT (S) đúng lúc: khớp ở giá đóng cửa của nến đang hiện.",
  "Hết nến thì tự tất toán. Ai giữ tài sản cao hơn thì thắng, rồi lộ mã và dấu vết Wyckoff.",
];

/** Biểu tượng từng đối thủ */
export const BOT_ICON: Record<BotId, typeof Bot> = { novice: Sprout, disciplined: Bot, composite: Crown };
/** Biểu tượng đối thủ, cả bạn bè (chủ phòng thách đấu) */
export const foeIcon = (kind: BotId | "friend") => (kind === "friend" ? UserRound : BOT_ICON[kind]);

export function DuelLobby({ rules, bot, onBot, record, seeds, loading, error, onStart, league }: {
  /** Luật của trận đã tải sẵn (vốn, phí, thuế theo config/paper.yaml); null khi đang tải */
  rules: DuelRules | null;
  bot: BotId;
  onBot: (b: BotId) => void;
  record: DuelRecord;
  seeds: number;
  loading: boolean;
  error: string | null;
  onStart: () => void;
  /** Mở từ giải nhóm (`?giai=`): phòng tạo ở sảnh gửi tới thành viên giải */
  league: { code: string; name: string } | null;
}) {
  const played = record.win + record.draw + record.lose;
  return (
    <section aria-labelledby="duel-title" className="relative mx-auto w-full max-w-[960px] animate-game-rise overflow-hidden rounded-2xl border border-line bg-surface">
      <div aria-hidden className="pointer-events-none absolute -top-32 -right-24 size-80 rounded-full bg-game-accent/10 blur-3xl" />
      <div className="relative grid gap-5 p-4 sm:p-7 md:grid-cols-[1.1fr_1fr] md:gap-8">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="w-fit rounded-full border border-game-accent/40 bg-game-accent/10 px-2.5 py-0.5 text-xs font-semibold text-game-accent">Blind Candle Arena · đấu 1v1</span>
            <h1 id="duel-title" className="m-0 text-[26px] leading-tight font-bold tracking-tight text-fg sm:text-[32px]">Đấu Trường Nến Mù</h1>
            <p className="m-0 text-[15px] leading-relaxed text-fg-2">Cùng biểu đồ, cùng số vốn, không biết mã. Phản xạ và kỷ luật quyết định ai thắng.</p>
          </div>

          <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0">
            <Fact icon={Coins} value={rules ? fmtMoney(rules.capitalVnd) : "—"} label="vốn mỗi bên" />
            <Fact icon={Clock3} value={rules ? `${rules.runBars} giây` : "—"} label={rules ? `${rules.runBars} phiên chạy` : "phiên chạy"} />
            <Fact icon={Repeat} value={rules ? `${rules.maxBuys} Mua · ${rules.maxSells} Bán` : "—"} label="lượt lệnh" />
          </ul>

          <div className="rounded-lg border border-line bg-sunken/70 px-3 py-2.5 text-[13px] leading-relaxed text-fg-2">
            <p className="m-0">
              <b className="text-fg">Thắng</b> <span className="font-mono font-bold text-medal-gold">+{SEEDS.win}</span> · <b className="text-fg">Hòa</b> +{SEEDS.draw} · <b className="text-fg">Thua</b> +{SEEDS.lose} Hạt Mầm. Chênh dưới 0,1% là hòa.
            </p>
            <p className="m-0 mt-1 flex items-start gap-1.5">
              <Coins className="mt-0.5 size-3.5 shrink-0 text-game-accent" aria-hidden />
              <span>Phí {rules ? fmtWeight(rules.feePct) : "—"} mỗi chiều, thuế bán {rules ? fmtWeight(rules.sellTaxPct) : "—"} như Đầu tư giả lập: bấm loạn sẽ bị phí ăn mòn.</span>
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <h2 className="m-0 text-sm font-semibold text-fg">Chọn đối thủ</h2>
            <div role="radiogroup" aria-label="Đối thủ" className="flex flex-col gap-2">
              {BOT_ORDER.map((id) => {
                const b = BOTS[id];
                const on = id === bot;
                const Icon = BOT_ICON[id];
                return (
                  <button
                    key={id} type="button" role="radio" aria-checked={on} onClick={() => onBot(id)}
                    className={cx(
                      "flex w-full cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-[border-color,background-color,transform] duration-150",
                      "hover:-translate-y-px focus-visible:outline-2 focus-visible:outline-game-accent",
                      on ? "border-game-accent bg-game-accent/10" : "border-line bg-raised hover:border-game-accent/50",
                    )}
                  >
                    <span className={cx("grid size-9 shrink-0 place-items-center rounded-lg", on ? "bg-game-accent text-bg" : "bg-sunken text-game-accent")}>
                      <Icon className="size-4.5" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="text-sm font-bold text-fg">{b.name}</span>
                        <span className="text-xs text-muted">{b.level}</span>
                      </span>
                      <span className="block truncate text-xs text-fg-2">{b.style}</span>
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-0.5 text-medal-gold" aria-label={`Độ khó ${b.stars} trên 3`}>
                      {[1, 2, 3].map((k) => <Star key={k} className={cx("size-3.5", k <= b.stars ? "fill-current" : "opacity-25")} aria-hidden />)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <Button autoFocus onClick={onStart} disabled={loading} aria-busy={loading} className="inline-flex h-12 items-center gap-2 px-6 text-[15px]">
                {loading
                  ? <><LoaderCircle className="size-4 animate-spin" aria-hidden /> Đang chọn biểu đồ...</>
                  : <>Vào trận <ArrowRight className="size-4" aria-hidden /></>}
              </Button>
              <span className="inline-flex items-center gap-1.5 text-sm text-muted">
                <Sprout className="size-4 text-medal-gold" aria-hidden /><b className="font-mono text-fg tabular-nums">{fmtInt(seeds)}</b> Hạt Mầm
              </span>
            </div>
            {error && <p className="m-0 text-sm text-neg" role="alert">{error}</p>}
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <div>
            <h2 className="m-0 mb-2 text-sm font-semibold text-fg">Cách chơi</h2>
            <ol className="m-0 flex list-none flex-col gap-2 p-0">
              {STEPS.map((s, i) => (
                <li key={s} className="flex gap-2.5 text-[13px] leading-relaxed text-fg-2">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-raised font-mono text-xs font-bold text-game-accent">{i + 1}</span>
                  {s}
                </li>
              ))}
            </ol>
          </div>

          <div>
            <h2 className="m-0 mb-2 text-sm font-semibold text-fg">Quy tắc của {BOTS[bot].name}</h2>
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
              {BOTS[bot].rules.map((r) => (
                <li key={r} className="flex items-start gap-2 rounded-lg border border-line bg-raised px-2.5 py-2 text-[13px] text-fg-2">
                  <Bot className="mt-0.5 size-3.5 shrink-0 text-game-accent" aria-hidden />{r}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="m-0 mb-2 text-sm font-semibold text-fg">Thành tích của bạn</h2>
            <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0">
              <RecordStat icon={Trophy} label="Thắng" value={fmtInt(record.win)} tone="text-pos" />
              <RecordStat icon={Swords} label="Hòa · Thua" value={`${fmtInt(record.draw)} · ${fmtInt(record.lose)}`} />
              <RecordStat icon={Crown} label="Kỷ lục lợi nhuận" value={record.bestPct == null ? "—" : fmtPct2(record.bestPct)} tone="text-medal-gold" />
            </ul>
            {played === 0 && <p className="m-0 mt-1.5 text-xs text-muted">Chưa có trận nào trên trình duyệt này.</p>}
          </div>

          <JoinRoomCard league={league} />

          <p className="m-0 text-xs leading-relaxed text-muted">
            Biểu đồ thật trong quá khứ (giá đã điều chỉnh) hoặc mô phỏng, để luyện phản xạ; không phải khuyến nghị mua bán. Hạt Mầm
            chỉ lưu trên trình duyệt này.
          </p>
        </div>
      </div>
    </section>
  );
}

function Fact({ icon: Icon, value, label }: { icon: typeof Clock3; value: string; label: string }) {
  return (
    <li className="flex min-w-0 flex-col gap-1 rounded-lg border border-line bg-raised px-2.5 py-2">
      <Icon className="size-4 text-game-accent" aria-hidden />
      <span className="text-[13px] font-bold text-fg tabular-nums sm:text-base">{value}</span>
      <span className="text-xs text-muted">{label}</span>
    </li>
  );
}

function RecordStat({ icon: Icon, label, value, tone }: { icon: typeof Clock3; label: string; value: string; tone?: string }) {
  return (
    <li className="flex flex-col gap-1 rounded-lg border border-line bg-raised px-2.5 py-2">
      <Icon className={cx("size-4", tone ?? "text-muted")} aria-hidden />
      <span className={cx("font-mono text-base font-bold tabular-nums", tone ?? "text-fg")}>{value}</span>
      <span className="text-xs leading-tight text-muted">{label}</span>
    </li>
  );
}
