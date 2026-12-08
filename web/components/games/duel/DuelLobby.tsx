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
  const InfoIcon = BOT_ICON[bot];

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
    <section aria-labelledby="duel-title" className="relative mx-auto flex w-full max-w-[1040px] animate-game-rise flex-col gap-4">
      {/* Banner trận: huy hiệu luật lấy từ server */}
      <header className="game-card-hi relative overflow-hidden rounded-2xl border border-transparent p-4 sm:p-6">
        <div aria-hidden className="pointer-events-none absolute -top-28 -right-16 size-72 rounded-full bg-game-duel/15 blur-3xl" />
        <div className="relative flex flex-col gap-3">
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-game-duel/40 bg-game-duel/10 px-2.5 py-0.5 font-mono text-xs font-semibold tracking-wider text-game-duel">
            <Swords className="size-3.5" aria-hidden />ĐẤU 1V1 · MÃ ẨN DANH
          </span>
          <h1 id="duel-title" className="m-0 text-[28px] leading-tight font-black tracking-tight text-fg sm:text-[36px]">Đấu Trường Nến Mù</h1>
          <p className="m-0 max-w-xl text-[15px] leading-relaxed text-fg-2">Cùng biểu đồ, cùng số vốn, không biết mã. Phản xạ và kỷ luật quyết định ai thắng.</p>
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0" aria-label="Thông số trận">
            <Badge icon={Coins} text={rules ? `Vốn ${fmtMoney(rules.capitalVnd)}` : "Vốn —"} />
            <Badge icon={Clock3} text={rules ? `${rules.runBars} giây` : "— giây"} />
            <Badge icon={Repeat} text={rules ? `Tối đa ${rules.maxBuys} Mua – ${rules.maxSells} Bán` : "— lượt lệnh"} />
          </ul>
        </div>
      </header>

      {/* Cách chơi: ba thẻ bước */}
      <ol className="m-0 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-3" aria-label="Cách chơi">
        {stepsOf(rules).map((s, i) => (
          <li key={s} className="game-card flex gap-2.5 rounded-xl border border-transparent p-3 text-[13px] leading-relaxed text-fg-2">
            <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-game-duel/15 font-mono text-sm font-black text-game-duel">{i + 1}</span>
            {s}
          </li>
        ))}
      </ol>

      <div className="grid gap-4 lg:grid-cols-[1.45fr_1fr]">
        <div className="flex flex-col gap-3">
          <h2 id="duel-bots" className="m-0 text-sm font-bold tracking-wide text-fg uppercase">Chọn đối thủ</h2>
          <div role="radiogroup" aria-labelledby="duel-bots" className="grid gap-3 sm:grid-cols-3" onKeyDown={onKey}>
            {BOT_ORDER.map((id, k) => {
              const b = BOTS[id];
              const on = id === bot;
              const Icon = BOT_ICON[id];
              const t = TIER[b.stars];
              return (
                <button
                  key={id} ref={(el) => { radios.current[k] = el; }} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1}
                  onClick={() => onBot(id)} aria-label={`${b.name}, độ khó ${b.level}, cắt lỗ ${b.stop}, chốt lời ${b.take}`}
                  className={cx(
                    "game-card relative flex cursor-pointer flex-col items-center gap-2 overflow-hidden rounded-xl border border-transparent p-3.5 text-center transition-[transform,box-shadow] duration-200",
                    "hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-game-duel",
                    on && cx("-translate-y-0.5 ring-2", t.ring),
                  )}
                >
                  <span aria-hidden className={cx("pointer-events-none absolute -top-10 left-1/2 size-28 -translate-x-1/2 rounded-full blur-2xl transition-opacity", t.glow, on ? "opacity-100" : "opacity-30")} />
                  <span className={cx("relative grid size-14 place-items-center rounded-2xl border", t.badge)}><Icon className="size-7" aria-hidden /></span>
                  <span className="relative text-[15px] font-black text-fg">{b.name}</span>
                  <span className={cx("relative rounded-full border px-2 py-px text-[11px] leading-4 font-semibold", LEVEL_TONE[b.stars])}>{b.level}</span>
                  <span className="relative inline-flex items-center gap-0.5 text-medal-gold" aria-hidden>
                    {[1, 2, 3].map((n) => <Star key={n} className={cx("size-3.5", n <= b.stars ? "fill-current" : "opacity-25")} />)}
                  </span>
                  <span className="relative flex w-full flex-col gap-1" aria-hidden>
                    <span className="flex justify-between text-[11px] text-muted"><span>Sức mạnh</span><span className="tabular-nums">{b.stars}/3</span></span>
                    <span className="flex gap-1">
                      {[1, 2, 3].map((n) => <span key={n} className={cx("h-1.5 flex-1 rounded-full", n <= b.stars ? t.bar : "bg-sunken")} />)}
                    </span>
                  </span>
                  <span className="relative text-xs leading-snug text-fg-2">{b.style}</span>
                </button>
              );
            })}
          </div>

          <dl className="game-card m-0 grid grid-cols-[5.5rem_1fr] gap-px overflow-hidden rounded-xl border border-transparent text-[13px]">
            <dt className="col-span-2 flex items-center gap-2 bg-raised px-3 py-2 text-xs font-semibold tracking-wide text-muted uppercase">
              <InfoIcon className="size-3.5 text-game-duel" aria-hidden />Quy tắc của {info.name}
            </dt>
            {([["Vào lệnh", info.entry], ["Cắt lỗ", info.stop], ["Chốt lời", info.take]] as const).map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="bg-sunken px-3 py-2 text-muted">{k}</dt>
                <dd className="m-0 bg-raised px-3 py-2 text-fg">{v}</dd>
              </div>
            ))}
          </dl>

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

        <div className="flex flex-col gap-3">
          <h2 className="m-0 text-sm font-bold tracking-wide text-fg uppercase">Thưởng và thành tích</h2>
          <dl className="game-card m-0 grid grid-cols-3 gap-2 rounded-xl border border-transparent p-3 text-center">
            {([["Thắng", SEEDS.win, "text-medal-gold"], ["Hòa", SEEDS.draw, "text-fg"], ["Thua", SEEDS.lose, "text-fg-2"]] as const).map(([k, v, tone]) => (
              <div key={k} className="flex flex-col gap-0.5">
                <dd className={cx("m-0 font-mono text-xl font-black tabular-nums", tone)}>+{v}</dd>
                <dt className="flex items-center justify-center gap-1 text-xs text-muted"><Sprout className="size-3 text-medal-gold" aria-hidden />{k}</dt>
              </div>
            ))}
            <p className="col-span-3 m-0 border-t border-line pt-2 text-xs leading-relaxed text-muted">
              {drawText()}. Phí {rules ? fmtWeight(rules.feePct) : "—"} mỗi chiều, thuế bán {rules ? fmtWeight(rules.sellTaxPct) : "—"}: mua bán liên tục bị phí ăn mòn.
            </p>
          </dl>
          <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0">
            <RecordStat icon={Trophy} label="Thắng" value={fmtInt(record.win)} tone="text-pos" />
            <RecordStat icon={Swords} label="Hòa · Thua" value={`${fmtInt(record.draw)} · ${fmtInt(record.lose)}`} />
            <RecordStat icon={Crown} label="Lợi nhuận cao nhất" value={record.bestPct == null ? "—" : fmtPct2(record.bestPct)} tone="text-medal-gold" />
          </ul>
          {played === 0 && <p className="m-0 -mt-1 text-xs text-muted">Chưa có trận nào trên trình duyệt này.</p>}
          <JoinRoomCard league={league} />
          <p className="m-0 text-xs leading-relaxed text-muted">
            Biểu đồ thật trong quá khứ (giá đã điều chỉnh) hoặc mô phỏng, để luyện phản xạ; không phải khuyến nghị mua bán.
            Hạt Mầm cộng vào ví chung ở Sảnh Gieo Hạt.
          </p>
        </div>
      </div>
    </section>
  );
}

/** Màu theo cấp sao: dễ xanh, vừa hổ phách, khó đỏ */
const TIER: Record<1 | 2 | 3, { ring: string; glow: string; badge: string; bar: string }> = {
  1: { ring: "ring-pos", glow: "bg-pos/30", badge: "border-pos/40 bg-pos/10 text-pos", bar: "bg-pos" },
  2: { ring: "ring-ref", glow: "bg-ref/30", badge: "border-ref/40 bg-ref/10 text-ref", bar: "bg-ref" },
  3: { ring: "ring-neg", glow: "bg-neg/30", badge: "border-neg/40 bg-neg/10 text-neg", bar: "bg-neg" },
};

function Badge({ icon: Icon, text }: { icon: typeof Clock3; text: string }) {
  return (
    <li className="inline-flex items-center gap-1.5 rounded-full border border-line bg-raised px-3 py-1.5 text-[13px] font-semibold text-fg tabular-nums">
      <Icon className="size-3.5 text-game-duel" aria-hidden />{text}
    </li>
  );
}

function RecordStat({ icon: Icon, label, value, tone }: { icon: typeof Clock3; label: string; value: string; tone?: string }) {
  return (
    <li className="game-card flex flex-col gap-1 rounded-xl border border-transparent px-2.5 py-2">
      <Icon className={cx("size-4", tone ?? "text-muted")} aria-hidden />
      <span className={cx("font-mono text-base font-bold tabular-nums", tone ?? "text-fg")}>{value}</span>
      <span className="text-xs leading-tight text-muted">{label}</span>
    </li>
  );
}
