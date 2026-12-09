// Khung Kịch bản (Scenario Briefing) của Bản Lĩnh Vào Lệnh (#103): giờ phiên, tên tình huống, bối cảnh, giá tham chiếu,
// trần, sàn, mức giá dự kiến và trạng thái tài khoản (tiền mặt, cổ phiếu đang giữ, dư nợ, NAV, hạn mức Margin, Rtt). Số
// do server trả, ở đây chỉ định dạng theo `.claude/rules/money.md`.
import { Clock3, Newspaper } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { fmtBoardPrice, fmtInt, fmtMoney, fmtRate, fmtVolume, fmtWeight } from "@/lib/format";
import { rttZone, type DrillBrief } from "@/lib/games/order";

const ZONE = { safe: ["An toàn", "text-pos"], call: ["Cảnh báo", "text-ref"], force: ["Giải chấp", "text-neg"] } as const;

export function SessionBadge({ brief, className }: { brief: DrillBrief; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-full border border-game-order/45 bg-game-order/12 px-2.5 py-0.5 text-xs font-bold text-game-order", className)}>
      <Clock3 className="size-3.5" aria-hidden />
      <span className="font-mono tabular-nums">{brief.clock}</span>
      <span aria-hidden>·</span>
      {brief.session_label}
    </span>
  );
}

export function ScenarioBanner({ brief }: { brief: DrillBrief }) {
  return (
    <section aria-labelledby="drill-scenario" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <SessionBadge brief={brief} />
          <span className="rounded-md border border-line-strong bg-raised px-2 py-0.5 font-mono text-xs font-bold text-fg">{brief.symbol}</span>
          <span className="text-xs text-muted">{brief.exchange} · mã hư cấu</span>
        </div>
        <h2 id="drill-scenario" className="m-0 text-lg leading-snug font-bold text-fg sm:text-xl">{brief.title}</h2>
        <p className="m-0 flex gap-2 text-sm leading-relaxed text-fg-2">
          <Newspaper className="mt-0.5 size-4 shrink-0 text-game-order" aria-hidden />
          <span>{brief.context}</span>
        </p>
      </div>
      <dl className="m-0 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        {([
          ["Tham chiếu", brief.ref, "text-ref"],
          ["Trần", brief.ceiling, "text-ceiling"],
          ["Sàn", brief.floor, "text-floor"],
          [brief.indicative_label, brief.indicative, "text-game-order"],
        ] as const).map(([label, v, tone]) => (
          <div key={label} className="flex min-w-0 flex-col gap-0.5 rounded-lg border border-line bg-sunken px-2 py-1.5">
            <dt className="truncate text-muted" title={label}>{label}</dt>
            <dd className={cx("m-0 font-mono text-sm font-bold tabular-nums", tone)}>{fmtBoardPrice(v)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Trạng thái tài khoản trước lệnh. */
export function AccountPanel({ brief }: { brief: DrillBrief }) {
  const a = brief.account;
  const zone = rttZone(a.rtt_pct, a);
  const rows: [string, React.ReactNode][] = [
    ["Tiền mặt khả dụng", fmtMoney(a.cash)],
    ["Cổ phiếu đang giữ", a.holding ? <>{fmtInt(a.holding.qty)} cp · vốn {fmtBoardPrice(a.holding.avg_price)}</> : "Chưa có"],
    ["Dư nợ Margin", fmtMoney(a.debt)],
    ["Tài sản ròng (NAV)", fmtMoney(a.nav)],
    ["Hạn mức Margin", a.marginable ? <>{fmtMoney(a.margin_limit)} <span className="text-muted">(vay {fmtRate(a.margin_ratio_pct)})</span></> : "Không cấp"],
    ["Tỷ lệ an toàn Rtt", zone
      ? <span className={ZONE[zone][1]}>{fmtWeight(a.rtt_pct)} · {ZONE[zone][0]}</span>
      : <span className="text-pos">Chưa vay · An toàn</span>],
    ["Thanh khoản bình quân", `${fmtVolume(brief.avg_volume)} cp/phiên`],
  ];
  return (
    <section aria-label="Tài khoản trước lệnh" className="rounded-xl border border-line bg-sunken p-3">
      <h3 className="m-0 mb-2 text-xs font-semibold tracking-wide text-muted uppercase">Tài khoản</h3>
      <dl className="m-0 flex flex-col gap-1.5 text-[13px]">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-baseline justify-between gap-3">
            <dt className="text-muted">{k}</dt>
            <dd className="m-0 text-right font-mono font-semibold text-fg tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="m-0 mt-2 text-xs leading-relaxed text-faint tabular-nums">Rtt = NAV / giá trị cổ phiếu ký quỹ. Dưới {fmtRate(a.call_pct)} là Call Margin, dưới {fmtRate(a.force_pct)} bị bán giải chấp.</p>
    </section>
  );
}
