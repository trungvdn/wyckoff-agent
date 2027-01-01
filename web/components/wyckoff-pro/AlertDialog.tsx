"use client";

// Hộp Tạo cảnh báo giá (mockup Wyckoff Pro V4): hướng, ngưỡng giá, mốc có sẵn, xem trước rồi lưu; mỗi mã lưu được nhiều điều kiện.
// Điều kiện chỉ nằm trong trình duyệt này và được đối chiếu với giá đóng cửa khi mở trang, không gửi thông báo ra ngoài.
import { useId, useState, type FormEvent } from "react";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtInt, fmtPct2, fmtPrice } from "@/lib/format";
import type { WyckoffPro } from "@/lib/types";
import { dayTone } from "@/lib/dayTone";
import { parsePrice, ruleHit, type PriceRule } from "@/lib/wyckoffPro";
import { ProDialog } from "./ProDialog";
import { ProIcon } from "./ProIcon";
import css from "./Pro.module.css";
import { SAVE_ERROR } from "./SmallDialogs";

const SIDES = [["down", "Đóng cửa dưới"], ["up", "Đóng cửa trên"]] as const;
const sideText = (side: PriceRule["side"]) => (side === "down" ? "Đóng cửa dưới" : "Đóng cửa trên");

export function AlertDialog({ symbol, sub, pro: p, start, rules, onSave, onClose }: {
  symbol: string; sub: string; pro: WyckoffPro;
  /** Điều kiện điền sẵn: của kịch bản vừa bấm, không thì của kịch bản ưu tiên */
  start: PriceRule;
  rules: PriceRule[];
  onSave: (rules: PriceRule[]) => boolean;
  onClose: () => void;
}) {
  const id = useId();
  const form = `${id}-form`;
  const [side, setSide] = useState(start.side);
  const [text, setText] = useState(fmtPrice(start.price));
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const close = p.quote.price;
  const price = parsePrice(text);
  const saved = price !== null && rules.some((r) => r.side === side && r.price === price);

  const store = (next: PriceRule[], done: string) => setMessage(onSave(next) ? { text: done } : { text: SAVE_ERROR, error: true });
  /** Dòng vừa xóa mất khỏi trang: đưa focus tới nút Xóa kế tiếp, hết thì về nút Lưu */
  function remove(i: number, dialog: HTMLElement | null) {
    store(rules.filter((_, k) => k !== i), "Đã xóa cảnh báo");
    requestAnimationFrame(() => {
      const rest = dialog?.querySelectorAll<HTMLElement>("[data-remove]");
      (rest?.[Math.min(i, rest.length - 1)] ?? dialog?.querySelector<HTMLElement>("[type=submit]"))?.focus();
    });
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    if (price !== null && !saved) store([...rules, { side, price }], "Đã lưu cảnh báo");
  }

  return (
    <ProDialog variant="narrow" icon="bell" title="Tạo cảnh báo giá" sub={sub} onClose={onClose} foot={(
      <>
        <button type="button" onClick={(e) => e.currentTarget.closest("dialog")?.close()} className={css.outline}>Đóng</button>
        <p role={message?.error ? "alert" : "status"} className={cx("m-0 min-w-0 flex-1 text-right text-[13px]", message?.error ? "text-neg" : "text-pos")}>{message?.text}</p>
        {/* aria-disabled thay disabled: lưu xong nút vẫn giữ focus */}
        <button type="submit" form={form} aria-disabled={price === null || saved} className={css.primary}><ProIcon name="bell" />Lưu cảnh báo</button>
      </>
    )}>
      <form id={form} onSubmit={submit} autoComplete="off">
        <div className={cx(css.between, "mb-4")}>
          <span>Giá đóng cửa gần nhất</span>
          <span className="flex items-baseline gap-2"><b className="text-xl text-fg">{fmtPrice(close)}</b><small className={cx("text-xs", dayTone(p.quote.pct, p.quote.state))}>{fmtPct2(p.quote.pct)}</small></span>
        </div>
        <span id={`${id}-op`} className={css.fieldLabel}>Điều kiện kích hoạt</span>
        <div role="group" aria-labelledby={`${id}-op`} className={css.choices}>
          {SIDES.map(([key, label]) => (
            <button key={key} type="button" data-side={key} aria-pressed={side === key} onClick={() => setSide(key)}><ProIcon name={key} />{label}</button>
          ))}
        </div>
        <label htmlFor={`${id}-price`} className={css.fieldLabel}>Ngưỡng giá</label>
        <div className={css.priceField}>
          <input id={`${id}-price`} data-autofocus value={text} onChange={(e) => { setText(e.target.value); setMessage(null); }} inputMode="decimal" maxLength={10} aria-describedby={`${id}-view`} aria-invalid={price === null} />
          <small>nghìn đồng / CP</small>
        </div>
        <div role="group" aria-label="Mốc giá có sẵn" className={css.chips}>
          {p.levels.map((l) => (
            <button key={l.label} type="button" onClick={() => { setText(fmtPrice(l.price)); setSide(l.price > close ? "up" : "down"); setMessage(null); }}>{l.label} <b>{fmtPrice(l.price)}</b></button>
          ))}
        </div>
        <div id={`${id}-view`} className={cx(css.evidence, css.preview)} aria-live="polite">
          {price === null ? <span className="text-neg">Nhập giá lớn hơn 0, tối đa hai chữ số thập phân, ví dụ 20,45.</span> : (
            <span>
              <b className={css.gold}>{symbol} · {sideText(side)} {fmtPrice(price)}</b><br />
              {fmtPct2((price / close - 1) * 100)} so với giá đóng cửa · {saved ? "Đã lưu điều kiện này" : `${ruleHit({ side, price }, close) ? "Đã thỏa" : "Chưa thỏa"} ở phiên ${fmtDate(p.quote.date)}`}
            </span>
          )}
        </div>
      </form>
      {rules.length > 0 && (
        <section aria-label="Cảnh báo đã lưu" className={css.savedRules}>
          <b className="text-fg">Đã lưu · {fmtInt(rules.length)}</b>
          <ul>
            {rules.map((r, i) => (
              <li key={`${r.side}-${r.price}`} className={css.between}>
                <span>{sideText(r.side)} {fmtPrice(r.price)}{ruleHit(r, close) && <span className={cx(css.badge, css.climax, "ml-2")}>Đã thỏa</span>}</span>
                <button type="button" data-remove onClick={(e) => remove(i, e.currentTarget.closest("dialog"))} aria-label={`Xóa cảnh báo ${sideText(r.side).toLowerCase()} ${fmtPrice(r.price)}`} className={css.remove}>Xóa</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className={cx(css.small, "mt-3 mb-0!")}>Cảnh báo cục bộ: lưu trên trình duyệt này, tách theo tài khoản. Mỗi khi bạn mở trang của {symbol}, giá đóng cửa gần nhất được so với các điều kiện đã lưu. Không gửi Telegram, email hay chuông.</p>
    </ProDialog>
  );
}
