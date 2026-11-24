"use client";

// Quy tắc bán của một mã trong tài khoản ảo (#85 bước 6, docs/paper-trading.md#quy-tắc-bán): hiện trong form lệnh Bán như
// #77, cùng chip trạng thái với trang Nắm giữ; thêm, xóa quy tắc ngay ở đây. Chỉ quy tắc tính được từ chuỗi giá. Chỉ để
// xem: không điền giá hay khối lượng, không tự bán, không khuyên bán (mục Nguyên tắc).
import { useEffect, useState } from "react";
import { RuleBadges, StatusChip } from "@/components/portfolio/RulesPanel";
import { RuleDialog } from "@/components/portfolio/RuleDialog";
import { errMessage } from "@/components/portfolio/OrderTicket";
import { Button } from "@/components/ui/Button";
import { addPaperRule, deletePaperRule, getPaperRules } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { SYMBOL_RE } from "@/lib/market";
import { ruleThresholdText } from "@/lib/today";
import type { PaperRules as PaperRulesData } from "@/lib/types";
import { usePaperAccount } from "./PaperAccount";

export function PaperRules({ symbol, onChanged }: { symbol: string; onChanged?: () => void }) {
  const [loaded, setLoaded] = useState<{ symbol: string; data: PaperRulesData | null; error: string | null } | null>(null);
  const [tick, setTick] = useState(0);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const valid = SYMBOL_RE.test(symbol);
  const account = usePaperAccount();

  useEffect(() => {
    if (!valid) return;
    const ctl = new AbortController();
    getPaperRules(symbol, ctl.signal, account).then(
      (d) => setLoaded({ symbol, data: d, error: null }),
      (err: unknown) => { if (!ctl.signal.aborted) setLoaded({ symbol, data: null, error: errMessage(err, "Không tải được quy tắc bán.").message }); },
    );
    return () => ctl.abort();
  }, [symbol, valid, tick, account]);

  if (!valid) return null;
  const data = loaded?.symbol === symbol ? loaded.data : null;
  const loadError = loaded?.symbol === symbol ? loaded.error : null;
  const changed = () => { setTick((t) => t + 1); onChanged?.(); };

  async function remove(id: number) {
    setBusy(id);
    setError(null);
    try {
      await deletePaperRule(id);
      changed();
    } catch (err) {
      setError(errMessage(err, "Không xóa được quy tắc.").message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <section aria-label={`Quy tắc bán của ${symbol}`} className="flex flex-col gap-2 rounded-lg border border-line p-3 text-[13px]">
      <h3 className="m-0 flex flex-wrap items-center gap-2 text-[13px] font-semibold">
        Quy tắc bán của {symbol}
        {data?.as_of && data.held && <span className="font-normal text-muted">· theo phiên {fmtDate(data.as_of)}</span>}
        {data && <RuleBadges row={{ exit: data.exit }} />}
      </h3>
      {loadError && <p role="alert" className="m-0 text-neg">{loadError}</p>}
      {data && (data.rules.length === 0 ? (
        <p className="m-0 text-muted">Chưa đặt quy tắc bán cho {symbol} trong tài khoản ảo.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {data.rules.map((r) => (
            <li key={r.key} className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <StatusChip rule={r} groupReady={data.exit[r.side].ready} />
              <span>{r.label}</span>
              {data.held && <span className="font-mono text-xs text-muted">{ruleThresholdText(r)}</span>}
              <button type="button" disabled={busy === r.id} onClick={() => void remove(r.id)}
                className="ml-auto h-8 cursor-pointer rounded-md px-2 text-xs text-muted hover:text-neg disabled:opacity-50"
                aria-label={`Xóa quy tắc ${r.label}`}>
                Xóa
              </button>
            </li>
          ))}
        </ul>
      ))}
      {data && !data.held && data.rules.length > 0 && (
        <p className="m-0 text-xs text-muted">Chưa giữ {symbol}: quy tắc được chấm từ phiên mua đầu tiên, theo giá vốn của tài khoản ảo.</p>
      )}
      {error && <p role="alert" className="m-0 text-xs text-neg">{error}</p>}
      {data && data.rules.length < data.max && (
        <div><Button variant="ghost" className="h-9 px-3 text-xs" onClick={() => setAdding(true)}>Thêm quy tắc</Button></div>
      )}
      <p className="m-0 text-xs text-faint">Chỉ là trạng thái các quy tắc bạn đã đặt, không phải khuyến nghị mua bán. Hệ thống không tự bán.</p>
      {adding && data && (
        <RuleDialog
          symbols={[symbol]}
          symbol={symbol}
          rule={null}
          catalog={data.catalog}
          costOf={() => null}
          onClose={() => setAdding(false)}
          onSaved={() => { setAdding(false); changed(); }}
          save={(s, kind, value, side, options) => addPaperRule(s, kind, value, side, options, account)}
        />
      )}
    </section>
  );
}
