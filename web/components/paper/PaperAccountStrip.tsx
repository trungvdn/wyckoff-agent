"use client";

// Dải tài khoản trên cùng của bàn giao dịch (trang Đặt lệnh, docs/paper-trading.md#bố-cục): chọn tài khoản, nhắc đây là tiền ảo,
// rồi các số cần nhìn khi đặt lệnh, dồn về bên phải. Một hàng cao cố định; màn hẹp thì ẩn bớt số phụ, điện thoại vuốt ngang.
// Mọi con số do server tính (/api/paper).
import { RotateCcw } from "lucide-react";
import { memo, useEffect, useState } from "react";
import { SupportEntry } from "@/components/common/SupportEntry";
import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { sharedPaperAccounts } from "@/lib/api";
import { fmtDec2, fmtMoney, fmtPct2, fmtWeight } from "@/lib/format";
import type { PaperAccountOption, PaperOverview } from "@/lib/types";
import { Term } from "./glossary";
import { pnlTone as tone, sessionNote } from "./labels";
import { marginHelp, marginState } from "./MarginGauge";
import { contestBadge, usePickPaperAccount } from "./PaperAccount";

function Stat({ label, value, sub, valueTone, subTone, help, className }: {
  label: string; value: string; sub?: string | null; valueTone?: string; subTone?: string; help: React.ReactNode; className?: string;
}) {
  return (
    <div className={cx("flex flex-none flex-col justify-center border-l border-line px-3.5 xl:px-4", className)}>
      <dt className="flex items-center gap-1 text-xs leading-[18px] whitespace-nowrap text-muted">{label}{help}</dt>
      <dd className="m-0 flex items-baseline gap-1.5 font-mono text-sm leading-5 whitespace-nowrap tabular-nums">
        <span className={cx("font-semibold", valueTone ?? "text-fg")}>{value}</span>
        {sub && <span className={cx("text-xs", subTone ?? "text-muted")}>{sub}</span>}
      </dd>
    </div>
  );
}

export const PaperAccountStrip = memo(function PaperAccountStrip({ d, account, dim, trial, onReset }: {
  d: PaperOverview; account: string | null; dim: boolean; trial: boolean;
  /** null: tài khoản giải, không đặt lại vốn */
  onReset: (() => void) | null;
}) {
  const pick = usePickPaperAccount();
  const [options, setOptions] = useState<PaperAccountOption[]>([]);
  useEffect(() => {
    if (trial) return;
    let alive = true;
    sharedPaperAccounts().then((r) => { if (alive) setOptions(r.accounts); }).catch(() => undefined);   // lỗi: chỉ còn tên tài khoản
    return () => { alive = false; };
  }, [trial]);
  const current = options.find((o) => o.code === account) ?? null;
  const badge = current ? contestBadge(current) : null;
  const m = d.margin;
  const settle = `Cổ phiếu và tiền bán về lúc ${d.config.settle_time} ngày T+${d.config.settle_days}.`;
  return (
    <section aria-label="Tài khoản giả lập" className="no-scrollbar flex h-full items-stretch overflow-x-auto max-wide:h-14">
      <div className="flex flex-none items-center gap-2 px-3 sm:px-4">
        {options.length > 0 || account ? (
          <>
            <label htmlFor="paper-account" className="sr-only">Tài khoản</label>
            <select id="paper-account" value={account ?? ""} onChange={(e) => pick(e.target.value || null)}
              className="h-9 w-40 cursor-pointer rounded-md border border-field-line bg-sunken px-2 text-[13px] font-semibold text-fg xl:w-44">
              <option value="">Tập luyện</option>
              {options.map((o) => <option key={o.code} value={o.code}>{o.kind === "league" ? `Nhóm · ${o.name}` : o.name}</option>)}
              {account && !current && <option value={account}>{d.contest?.name ?? account}</option>}
            </select>
          </>
        ) : <span className="text-[13px] font-semibold whitespace-nowrap text-fg">{trial ? "Chơi thử" : "Tập luyện"}</span>}
        <span className={cx("inline-flex h-6 items-center gap-1 rounded px-2 text-xs font-medium whitespace-nowrap", badge ? badge.cls : "bg-ref/15 text-ref")}>
          {badge ? badge.text : "Tiền ảo"}
          <HelpTip term="Tài khoản giả lập" float>
            Đây không phải tài khoản chứng khoán thật.{" "}
            {d.live_matching
              ? "Lệnh LO, MTL khớp ngay trong phiên theo từng lệnh khớp thật từ lúc đặt; ATO, ATC khớp sau phiên. "
              : "Lệnh khớp sau phiên theo giá khớp thật từng phút từ lúc đặt. "}
            {settle} Không lệnh nào gửi lên sàn.
          </HelpTip>
        </span>
        {onReset && (
          <button type="button" onClick={onReset} aria-label="Đặt lại vốn" title="Đặt lại vốn"
            className="grid size-8 flex-none cursor-pointer place-items-center rounded-md text-muted transition-colors hover:bg-raised hover:text-fg focus-visible:outline-2 focus-visible:outline-pos">
            <RotateCcw aria-hidden="true" className="size-4" />
          </button>
        )}
      </div>
      <dl aria-busy={dim} className={cx("m-0 ml-auto flex flex-none items-stretch transition-opacity duration-150", dim && "opacity-60")}>
        <Stat label="Tài sản ròng" value={fmtMoney(d.total)} sub={fmtPct2(d.pnl_pct)} subTone={tone(d.pnl_vnd)}
          help={<HelpTip term="Tài sản ròng" float>Tiền mặt cộng giá trị cổ phiếu theo giá mới nhất, trừ dư nợ Margin. So với vốn ban đầu {fmtMoney(d.capital)}: {fmtMoney(d.pnl_vnd, true)}.</HelpTip>} />
        <Stat label={`Lãi lỗ trong phiên${sessionNote(d.day_session, d.as_of) ? ` (${sessionNote(d.day_session, d.as_of)?.replace("phiên ", "")})` : ""}`}
          value={fmtMoney(d.day_pnl_vnd, true)} valueTone={tone(d.day_pnl_vnd)}
          sub={d.day_pnl_pct == null ? null : fmtPct2(d.day_pnl_pct)} subTone={tone(d.day_pnl_vnd)} help={<Term k="dayPnl" float />} />
        <Stat label="Sức mua" value={fmtMoney(d.available_cash)}
          help={<HelpTip term="Sức mua" float>Tiền còn đặt lệnh mua được, đã gồm {fmtMoney(d.pending_cash)} tiền bán chờ về. Rút được {fmtMoney(d.withdrawable_cash)}.</HelpTip>} />
        <Stat label="Đang phong tỏa" value={fmtMoney(d.locked)} help={<Term k="lock" float />} className="wide:hidden xl:flex" />
        <Stat label="Giá trị cổ phiếu" value={fmtMoney(d.stock_value)} className="wide:hidden min-[1360px]:flex"
          sub={d.total > 0 ? `${fmtWeight((d.stock_value / d.total) * 100)} tài sản` : null}
          help={<HelpTip term="Giá trị cổ phiếu" float>Cổ phiếu đang giữ, kể cả phần chờ về, tính theo giá mới nhất.</HelpTip>} />
        {m.allowed && (() => {
          const s = marginState(m);
          return <Stat label="Vay Margin" value={fmtMoney(m.debt)} subTone={s.tone} className={m.debt > 0 && m.status !== "safe" ? undefined : "wide:hidden min-[1500px]:flex"}
            sub={m.debt > 0 && m.rtt_pct != null ? `Rtt ${fmtDec2(m.rtt_pct)}% ${s.label}` : s.label}
            help={<HelpTip term="Ký quỹ (Margin)" float>{marginHelp(m)}</HelpTip>} />;
        })()}
      </dl>
      <div className="flex flex-none items-center border-l border-line px-3"><SupportEntry /></div>
    </section>
  );
});
