"use client";

// Sảnh chờ của Đấu Trường Nến Mù (#103), cùng bố cục với Thám Tử Báo Cáo Tài Chính: cột chính có tên, ba thông số trận
// (lấy từ luật server trả), luật chấm, chọn đối thủ (độ khó, quy tắc tách nhãn để so nhanh; phím mũi tên đổi đối thủ),
// nút Vào trận và Hạt Mầm; cột phụ có cách chơi, quy tắc của đối thủ đang chọn, thành tích, thẻ Thách đấu bạn bè (tạo
// phòng, nhập mã) và ghi chú. Hạt Mầm cộng vào ví chung ở Sảnh Gieo Hạt.
import { ArrowRight, Bot, Clock3, Coins, Crown, LoaderCircle, Repeat, Sprout, Star, Swords, Trophy, UserRound } from "lucide-react";
import { useRef, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtDec1, fmtInt, fmtMoney, fmtPct2, fmtWeight } from "@/lib/format";
import { BOT_ORDER, BOTS, DRAW_PCT, SEEDS, type BotId, type DuelRecord, type DuelRules } from "@/lib/games/duel";
import { JoinRoomCard } from "./DuelRoom";

/** Biểu tượng từng đối thủ */
export const BOT_ICON: Record<BotId, typeof Bot> = { novice: Sprout, disciplined: Bot, composite: Crown };
/** Biểu tượng đối thủ, cả bạn bè (chủ phòng thách đấu) */
export const foeIcon = (kind: BotId | "friend") => (kind === "friend" ? UserRound : BOT_ICON[kind]);

/** Màu nhãn độ khó: dễ xanh, vừa vàng tham chiếu, khó đỏ */
const LEVEL_TONE: Record<1 | 2 | 3, string> = {
  1: "border-pos/40 bg-pos/10 text-pos",
  2: "border-ref/40 bg-ref/10 text-ref",
  3: "border-neg/40 bg-neg/10 text-neg",
};

/** Cách chơi theo luật trận (số nến, thời lượng lấy từ server). */
export function stepsOf(rules: DuelRules | null): string[] {
  const lead = rules?.leadBars ?? 20;
  const run = rules?.runBars ?? 60;
  return [
    `Đọc ${lead} nến đầu của một mã ẩn tên. Sau đếm ngược, ${run} nến tiếp theo chạy ra, mỗi giây một nến.`,
    "MUA ALL-IN (phím B) dùng hết tiền mặt; BÁN HẾT (phím S) bán toàn bộ cổ phiếu. Lệnh khớp ở giá đóng cửa của nến đang hiện.",
    "Hết giờ, cổ phiếu còn giữ tự bán ở giá đóng cửa nến cuối. Ai có tài sản cao hơn sau phí, thuế thì thắng.",
  ];
}

/** Câu luật hòa dùng chung: "Chênh lợi nhuận dưới 0,1 điểm % là hòa". */
export const drawText = () => `Chênh lợi nhuận dưới ${fmtDec1(DRAW_PCT)} điểm % là hòa`;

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
  const radios = useRef<(HTMLButtonElement | null)[]>([]);
  const info = BOTS[bot];

  // Nhóm nút chọn: mũi tên đổi đối thủ và chuyển focus (radiogroup chuẩn)
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const k = (BOT_ORDER.indexOf(bot) + step + BOT_ORDER.length) % BOT_ORDER.length;
    onBot(BOT_ORDER[k]);
    radios.current[k]?.focus();
  };

  return (
    <section aria-labelledby="duel-title" className="relative mx-auto w-full max-w-[960px] animate-game-rise overflow-hidden rounded-2xl border border-line bg-surface">
      <div aria-hidden className="pointer-events-none absolute -top-32 -right-24 size-80 rounded-full bg-game-accent/10 blur-3xl" />
      <div className="relative grid gap-5 p-4 sm:p-7 md:grid-cols-[1.1fr_1fr] md:gap-8">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="w-fit rounded-full border border-game-accent/40 bg-game-accent/10 px-2.5 py-0.5 text-xs font-semibold text-game-accent">Đấu 1v1 · mã ẩn danh</span>
            <h1 id="duel-title" className="m-0 text-[26px] leading-tight font-bold tracking-tight text-fg sm:text-[32px]">Đấu Trường Nến Mù</h1>
            <p className="m-0 text-[15px] leading-relaxed text-fg-2">Cùng biểu đồ, cùng số vốn, không biết mã. Phản xạ và kỷ luật quyết định ai thắng.</p>
          </div>

          <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0" aria-label="Thông số trận">
            <Fact icon={Coins} label="Vốn mỗi bên" value={rules ? fmtMoney(rules.capitalVnd) : "—"} />
            <Fact icon={Clock3} label="Thời lượng" value={rules ? `${rules.runBars} giây` : "—"} sub={rules ? `${rules.leadBars} nến đọc trước, ${rules.runBars} nến chạy` : undefined} />
            <Fact icon={Repeat} label="Lượt lệnh" value={rules ? `${rules.maxBuys} Mua · ${rules.maxSells} Bán` : "—"} />
          </ul>

          <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-lg border border-line bg-sunken/70 px-3 py-2.5 text-[13px] leading-relaxed">
            <dt className="text-muted">Hạt Mầm</dt>
            <dd className="m-0 text-fg-2">
              Thắng <b className="font-mono text-medal-gold tabular-nums">+{SEEDS.win}</b> · Hòa <b className="font-mono text-fg tabular-nums">+{SEEDS.draw}</b> · Thua <b className="font-mono text-fg tabular-nums">+{SEEDS.lose}</b>
            </dd>
            <dt className="text-muted">Hòa khi</dt>
            <dd className="m-0 text-fg-2">{drawText()}</dd>
            <dt className="text-muted">Phí, thuế</dt>
            <dd className="m-0 text-fg-2">
              Phí {rules ? fmtWeight(rules.feePct) : "—"} mỗi chiều, thuế bán {rules ? fmtWeight(rules.sellTaxPct) : "—"}, như Đầu tư giả lập. Mua bán liên tục sẽ bị phí ăn mòn.
            </dd>
          </dl>

          <div className="flex flex-col gap-2">
            <h2 id="duel-bots" className="m-0 text-sm font-semibold text-fg">Chọn đối thủ</h2>
            <div role="radiogroup" aria-labelledby="duel-bots" className="flex flex-col gap-2" onKeyDown={onKey}>
              {BOT_ORDER.map((id, k) => {
                const b = BOTS[id];
                const on = id === bot;
                const Icon = BOT_ICON[id];
                return (
                  <button
                    key={id} ref={(el) => { radios.current[k] = el; }} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1}
                    onClick={() => onBot(id)} aria-label={`${b.name}, độ khó ${b.level}, cắt lỗ ${b.stop}, chốt lời ${b.take}`}
                    className={cx(
                      "flex w-full cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-[border-color,background-color,transform] duration-150",
                      "hover:-translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-game-accent",
                      on ? "border-game-accent bg-game-accent/10" : "border-line bg-raised hover:border-game-accent/50",
                    )}
                  >
                    <span className={cx("grid size-9 shrink-0 place-items-center rounded-lg", on ? "bg-game-accent text-bg" : "bg-sunken text-game-accent")}>
                      <Icon className="size-4.5" aria-hidden />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-sm font-bold text-fg">{b.name}</span>
                        <span className={cx("rounded-full border px-1.5 py-px text-[11px] leading-4 font-semibold", LEVEL_TONE[b.stars])}>{b.level}</span>
                      </span>
                      <span className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-fg-2">
                        <span><span className="text-muted">Cắt lỗ:</span> {b.stop}</span>
                        <span><span className="text-muted">Chốt lời:</span> {b.take}</span>
                      </span>
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-0.5 text-medal-gold" aria-hidden>
                      {[1, 2, 3].map((n) => <Star key={n} className={cx("size-3.5", n <= b.stars ? "fill-current" : "opacity-25")} />)}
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
                  : <>Vào trận với {info.name} <ArrowRight className="size-4" aria-hidden /></>}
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
              {stepsOf(rules).map((s, i) => (
                <li key={s} className="flex gap-2.5 text-[13px] leading-relaxed text-fg-2">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-raised font-mono text-xs font-bold text-game-accent">{i + 1}</span>
                  {s}
                </li>
              ))}
            </ol>
          </div>

          <div>
            <h2 className="m-0 mb-1 text-sm font-semibold text-fg">Quy tắc của {info.name}</h2>
            <p className="m-0 mb-2 text-[13px] text-fg-2">{info.style}</p>
            <dl className="m-0 grid grid-cols-[5.5rem_1fr] gap-px overflow-hidden rounded-lg border border-line bg-line text-[13px]">
              {([["Vào lệnh", info.entry], ["Cắt lỗ", info.stop], ["Chốt lời", info.take]] as const).map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="bg-sunken px-2.5 py-2 text-muted">{k}</dt>
                  <dd className="m-0 bg-raised px-2.5 py-2 text-fg">{v}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div>
            <h2 className="m-0 mb-2 text-sm font-semibold text-fg">Thành tích của bạn</h2>
            <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0">
              <RecordStat icon={Trophy} label="Thắng" value={fmtInt(record.win)} tone="text-pos" />
              <RecordStat icon={Swords} label="Hòa · Thua" value={`${fmtInt(record.draw)} · ${fmtInt(record.lose)}`} />
              <RecordStat icon={Crown} label="Lợi nhuận cao nhất" value={record.bestPct == null ? "—" : fmtPct2(record.bestPct)} tone="text-medal-gold" />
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

function Fact({ icon: Icon, label, value, sub }: { icon: typeof Clock3; label: string; value: string; sub?: string }) {
  return (
    <li className="flex min-w-0 flex-col gap-1 rounded-lg border border-line bg-raised px-2.5 py-2">
      <span className="flex items-center gap-1.5 text-xs text-muted"><Icon className="size-3.5 shrink-0 text-game-accent" aria-hidden />{label}</span>
      <span className="text-[13px] font-bold text-fg tabular-nums sm:text-base">{value}</span>
      {sub && <span className="text-[11px] leading-tight text-muted">{sub}</span>}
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
