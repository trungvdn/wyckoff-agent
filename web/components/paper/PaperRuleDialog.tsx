"use client";

// Hộp thêm quy tắc bán của một mã trong tài khoản ảo (#85, docs/paper-trading.md#quy-tắc-bán), dùng chung cho thanh Quy tắc
// bán ở form Bán, nút "+ Đặt quy tắc bán" ở Danh mục và nút trên dòng báo khớp lệnh Mua. Danh mục loại quy tắc (chỉ loại
// tính từ chuỗi giá) giống nhau cho mọi mã nên tải một lần rồi giữ trong module. Hộp có form riêng: đưa ra body để không lồng
// trong form lệnh; chặn submit nổi lên form lệnh qua cây React.
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { RuleDialog, type RulePreview } from "@/components/portfolio/RuleDialog";
import type { RuleOptions } from "@/lib/api";
import { addPaperRule, getPaperRules, previewPaperRule } from "@/lib/api";
import { fmtBoardPrice } from "@/lib/format";
import type { RuleCatalogGroup, RuleItem } from "@/lib/types";
import { usePaperAccount } from "./PaperAccount";

let catalogCache: RuleCatalogGroup[] | null = null;

export function PaperRuleDialog({ symbol, catalog: given, onClose, onSaved }: {
  symbol: string;
  /** Đã có danh mục loại quy tắc (thanh Quy tắc bán vừa tải) thì truyền vào, khỏi tải lại */
  catalog?: RuleCatalogGroup[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const account = usePaperAccount();
  const [loaded, setLoaded] = useState<RuleCatalogGroup[] | null>(given ?? catalogCache);
  const [error, setError] = useState<string | null>(null);
  const catalog = given ?? loaded;
  // Ổn định qua các lần vẽ: hộp xem trước tải lại khi hàm này đổi
  const preview = useCallback(
    (s: string, kind: string, value: number | null, side: RuleItem["side"], options: RuleOptions, signal: AbortSignal): Promise<RulePreview> =>
      previewPaperRule(s, kind, value, side, options, signal, account),
    [account],
  );

  useEffect(() => {
    if (catalog) return;
    const ctl = new AbortController();
    getPaperRules(symbol, ctl.signal, account).then(
      (d) => { catalogCache = d.catalog; setLoaded(d.catalog); },
      () => { if (!ctl.signal.aborted) setError("Không tải được danh sách quy tắc."); },
    );
    return () => ctl.abort();
  }, [catalog, symbol, account]);

  useEffect(() => {
    if (!error) return;
    const t = setTimeout(onClose, 3000);
    return () => clearTimeout(t);
  }, [error, onClose]);

  if (error) {
    return createPortal(
      <p role="alert" data-floating-bottom="" className="fixed right-4 bottom-4 z-50 m-0 rounded-md border border-neg bg-surface px-3 py-2 text-xs text-neg shadow-lg">
        {error}
      </p>,
      document.body,
    );
  }
  if (!catalog) return null;
  return createPortal(
    <div onSubmit={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
      <RuleDialog
        symbols={[symbol]}
        symbol={symbol}
        rule={null}
        catalog={catalog}
        costOf={() => null}
        onClose={onClose}
        onSaved={onSaved}
        save={(s, kind, value, side, options) => addPaperRule(s, kind, value, side, options, account)}
        preview={preview}
        price={fmtBoardPrice}
      />
    </div>,
    document.body,
  );
}
