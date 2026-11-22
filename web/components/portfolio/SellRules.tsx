"use client";

// Trạng thái quy tắc bán trong form lệnh Bán (#77, docs/broker-dnse.md#quy-tắc-bán-trong-form-bán-77): các quy tắc
// của mã đang nắm giữ (quy tắc riêng và bộ quy tắc #38) đạt hay chưa, cùng chip trạng thái với trang Nắm giữ. Chỉ để
// xem: không đổi việc kiểm tra, gửi lệnh, không điền giá hay khối lượng, không khuyên bán (mục Nguyên tắc).
import Link from "next/link";
import { useEffect, useState } from "react";
import { getHoldingRules } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { PORTFOLIO_HREF, SYMBOL_RE } from "@/lib/market";
import { ruleThresholdText } from "@/lib/today";
import type { HoldingRules, RuleItem } from "@/lib/types";
import { RuleBadges, StatusChip } from "./RulesPanel";

const DELAY_MS = 400;

function groupReady(data: HoldingRules, r: RuleItem): boolean {
  const g = data.exit_groups.find((x) => x.set_id === r.set_id);
  return Boolean(g?.[r.side].ready);
}

/** `symbol` đã viết hoa. Lỗi tải hoặc gói không có Nắm giữ thì không hiện gì, không chặn đặt lệnh. */
export function SellRules({ symbol, immediate = false }: { symbol: string; immediate?: boolean }) {
  const [data, setData] = useState<HoldingRules | null>(null);
  const valid = SYMBOL_RE.test(symbol);

  useEffect(() => {
    if (!valid) return;
    const ctl = new AbortController();
    const t = setTimeout(() => {
      getHoldingRules(symbol, ctl.signal).then(setData, () => { if (!ctl.signal.aborted) setData(null); });
    }, immediate ? 0 : DELAY_MS);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [symbol, valid, immediate]);

  if (!valid || !data || data.symbol !== symbol) return null;
  const groups = [...new Set(data.rules.map((r) => r.set_name))];
  return (
    <section aria-label={`Quy tắc bán của ${symbol}`} className="flex flex-col gap-2 rounded-lg border border-line p-3 text-[13px]">
      <h3 className="m-0 flex flex-wrap items-center gap-2 text-[13px] font-semibold">
        Quy tắc bán của {symbol}
        {data.as_of && <span className="font-normal text-muted">· theo phiên {fmtDate(data.as_of)}</span>}
        {data.exit && <RuleBadges row={{ exit: data.exit }} />}
      </h3>
      {!data.held ? (
        <p className="m-0 text-muted">{symbol} chưa có trong Nắm giữ nên chưa có quy tắc bán.</p>
      ) : data.rules.length === 0 ? (
        <p className="m-0 text-muted">
          Chưa gắn quy tắc bán cho {symbol}. <Link href={PORTFOLIO_HREF} className="text-pos underline">Mở Nắm giữ</Link>
        </p>
      ) : (
        groups.map((name) => (
          <div key={name ?? "rieng"} className="flex flex-col gap-1">
            <span className="text-xs text-muted">{name ? `Bộ "${name}"` : "Quy tắc riêng của mã"}</span>
            <ul className="m-0 flex list-none flex-col gap-1 p-0">
              {data.rules.filter((r) => r.set_name === name).map((r) => (
                <li key={r.key} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <StatusChip rule={r} groupReady={groupReady(data, r)} />
                  <span>{r.label}</span>
                  <span className="font-mono text-xs text-muted">{ruleThresholdText(r)}</span>
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
      <p className="m-0 text-xs text-faint">Chỉ là trạng thái các quy tắc bạn đã đặt, không phải khuyến nghị mua bán.</p>
    </section>
  );
}
