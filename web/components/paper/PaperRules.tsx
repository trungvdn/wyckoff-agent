"use client";

// Quy tắc bán của một mã trong tài khoản ảo (#85 bước 6, docs/paper-trading.md#quy-tắc-bán): thanh nhắc một dòng trong form
// lệnh Bán (trên bảng tính tiền), bấm số quy tắc để xổ danh sách cùng chip trạng thái với trang Nắm giữ; + Thêm quy tắc mở
// hộp thiết lập. Chỉ quy tắc tính được từ chuỗi giá. Chỉ để xem: không điền giá hay khối lượng, không tự bán, không khuyên
// bán (mục Nguyên tắc).
import { ChevronRight, Plus } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { RuleBadges, StatusChip } from "@/components/portfolio/RulesPanel";
import { cx } from "@/components/ui/Card";
import { errMessage } from "@/components/portfolio/OrderTicket";
import { deletePaperRule, getPaperRules } from "@/lib/api";
import { fmtBoardPrice, fmtDate } from "@/lib/format";
import { SYMBOL_RE } from "@/lib/market";
import { ruleThresholdText } from "@/lib/today";
import type { PaperRules as PaperRulesData } from "@/lib/types";
import { usePaperAccount } from "./PaperAccount";
import { PaperRuleDialog } from "./PaperRuleDialog";

export function PaperRules({ symbol, version = 0, onChanged, open, onOpenChange }: {
  symbol: string;
  /** Tăng khi quy tắc được thêm từ ngoài (Danh mục, dòng báo khớp): tải lại */
  version?: number;
  onChanged?: () => void;
  /** Khối danh sách đang mở: form lệnh giữ để bấm nhãn Chốt lãi / Chốt lỗ ở Danh mục mở được từ ngoài */
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [loaded, setLoaded] = useState<{ symbol: string; data: PaperRulesData | null; error: string | null } | null>(null);
  const [tick, setTick] = useState(0);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const listId = useId();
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
  }, [symbol, valid, tick, account, version]);

  if (!valid) return null;
  // Đổi mã (bấm dòng Danh mục): giữ quy tắc của mã trước (mờ, không xóa được) tới khi mã mới về, không về "Đang tải…"
  // hay rỗng giữa chừng (.claude/rules/web.md, Order Panel Stability Rules)
  const fresh = loaded?.symbol === symbol;
  const data = loaded?.data ?? null;
  const stale = data != null && !fresh;
  const loadError = fresh ? loaded.error : null;
  const changed = () => { setTick((t) => t + 1); onChanged?.(); };

  async function remove(id: number) {
    setBusy(id);
    setError(null);
    try {
      await deletePaperRule(id, account);
      changed();
    } catch (err) {
      setError(errMessage(err, "Không xóa được quy tắc.").message);
    } finally {
      setBusy(null);
    }
  }

  const count = data?.rules.length ?? 0;
  const full = data != null && count >= data.max;
  return (
    <section aria-label={`Quy tắc bán của ${data?.symbol ?? symbol}`} aria-busy={!fresh || undefined} className="flex w-0 min-w-full flex-col gap-2 text-xs">
      {/* Một hàng: mũi tên + "Quy tắc bán (2)" + nhãn Chốt lãi/lỗ bên trái, "+ Thêm quy tắc" bên phải */}
      <div className="flex h-6 min-w-0 items-center justify-between gap-2">
        <div className={cx("flex min-w-0 items-center gap-2 transition-opacity duration-150", stale && "opacity-60")}>
          {data && count > 0 ? (
            <button type="button" aria-expanded={open} aria-controls={listId} onClick={() => onOpenChange(!open)}
              className="inline-flex flex-none cursor-pointer items-center gap-1 font-semibold text-fg hover:text-pos">
              <ChevronRight aria-hidden="true" className={`size-3.5 transition-transform ${open ? "rotate-90" : ""}`} />
              Quy tắc bán ({count})
            </button>
          ) : (
            <span className="flex-none font-semibold text-fg-2">Quy tắc bán</span>
          )}
          {!data && !loadError && <span className="text-faint">Đang tải…</span>}
          {data && count === 0 && <span className="truncate text-muted">Chưa đặt quy tắc</span>}
          {data && count > 0 && <RuleBadges row={{ exit: data.exit }} />}
        </div>
        {/* Luôn giữ chỗ ở góc phải: đang tải mã mới vẫn hiện; đủ số quy tắc tối đa thì ẩn (invisible) nhưng không bỏ khỏi hàng */}
        <button type="button" aria-label="Thêm quy tắc" onClick={() => setAdding(true)} disabled={data == null}
          aria-hidden={full || undefined} tabIndex={full ? -1 : undefined}
          className={cx("inline-flex shrink-0 cursor-pointer items-center gap-1 text-muted hover:text-fg disabled:cursor-default", full && "invisible")}>
          <Plus aria-hidden="true" className="size-3.5" strokeWidth={1.75} /> Thêm quy tắc
        </button>
      </div>
      {loadError && <p role="alert" className="m-0 text-neg">{loadError}</p>}
      {data && count > 0 && open && (
        <div id={listId} className={cx("flex flex-col gap-1.5 transition-opacity duration-150", stale && "opacity-60")}>
          {/* Mỗi quy tắc một thẻ: dòng trên chip trạng thái + tên (cắt bằng … khi dài) và Xóa; dòng dưới mức kích hoạt */}
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {data.rules.map((r) => (
              <li key={r.key} className="flex flex-col gap-0.5 rounded-md border border-line bg-sunken px-2.5 py-1.5">
                <div className="flex min-w-0 items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="flex-none"><StatusChip rule={r} groupReady={data.exit[r.side].ready} short /></span>
                    <span className="truncate text-[13px] text-fg" title={r.label}>{r.label}</span>
                  </div>
                  <button type="button" disabled={stale || busy === r.id} onClick={() => void remove(r.id)}
                    className="h-6 flex-none cursor-pointer rounded px-1.5 text-muted hover:text-neg disabled:opacity-50"
                    aria-label={`Xóa quy tắc ${r.label}`}>
                    Xóa
                  </button>
                </div>
                <span className="font-mono text-muted tabular-nums">
                  Mức kích hoạt: {data.held ? ruleThresholdText(r, fmtBoardPrice) : "—"}
                </span>
              </li>
            ))}
          </ul>
          {data.held
            ? data.as_of && <p className="m-0 text-muted">Theo phiên {fmtDate(data.as_of)}, giá vốn của tài khoản ảo.</p>
            : <p className="m-0 text-muted">Chưa giữ {data.symbol}: mức kích hoạt tính từ phiên mua đầu tiên, theo giá vốn của tài khoản ảo.</p>}
          <p className="m-0 text-faint">Chỉ là trạng thái các quy tắc bạn đã đặt, không phải khuyến nghị mua bán. Hệ thống không tự bán.</p>
        </div>
      )}
      {error && <p role="alert" className="m-0 text-neg">{error}</p>}
      {adding && data && (
        <PaperRuleDialog symbol={symbol} catalog={data.catalog} onClose={() => setAdding(false)}
          onSaved={() => { setAdding(false); onOpenChange(true); changed(); }} />
      )}
    </section>
  );
}
