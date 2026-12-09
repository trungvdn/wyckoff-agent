"use client";

// Thẻ Đặt lệnh của Bản Lĩnh Vào Lệnh (#103): cùng bố cục, màu và cách nhập với thẻ Đặt lệnh của Đầu tư giả lập
// (`components/paper/PaperTicket.tsx`): Mua / Bán, loại lệnh LO / ATO / ATC / MP (không phải LO thì khóa ô giá), giá có
// nút −/+ theo bước giá do server trả, khối lượng có nút 25/50/75/100%, nguồn vốn Tiền mặt hay Margin kèm Rtt dự kiến, và
// bắt buộc chọn Luận điểm vào lệnh (phím 1, 2, 3). Dòng gợi ý, lỗi có chiều cao cố định để nút Xác nhận không xô.
import { Crosshair, Loader2, TriangleAlert } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { inputCls, parsePrice } from "@/components/portfolio/OrderTicket";
import { stepPrice } from "@/components/paper/estimate";
import { cx } from "@/components/ui/Card";
import { boardPriceInput, fmtBoardPrice, fmtInt, fmtMoney, fmtRate, fmtWeight } from "@/lib/format";
import {
  KINDS, KIND_LABEL, QUICK_PCTS, maxQty, previewOrder, quickQty, rttZone,
  type DrillBrief, type DrillFunding, type DrillKind, type DrillOrderInput, type DrillSide,
} from "@/lib/games/order";

const STEP_BTN = "w-9 flex-none cursor-pointer border border-line-strong bg-sunken text-base text-fg hover:bg-raised disabled:cursor-default disabled:text-faint disabled:hover:bg-sunken";
const ZONE_TONE = { safe: "text-pos", call: "text-ref", force: "text-neg" } as const;
const ZONE_LABEL = { safe: "An toàn", call: "Cảnh báo Call", force: "Giải chấp" } as const;

export function DrillTicket({ brief, busy, error, locked, pick, onSubmit }: {
  brief: DrillBrief;
  busy: boolean;
  error: string | null;
  /** Hết giờ hoặc đang xem bảng chấm: khóa toàn bộ thẻ */
  locked: boolean;
  /** Giá bấm ở sổ lệnh; `n` tăng mỗi lần bấm */
  pick: { price: number; n: number } | null;
  onSubmit: (o: DrillOrderInput) => void;
}) {
  const id = useId();
  const [side, setSide] = useState<DrillSide>("buy");
  const [kind, setKind] = useState<DrillKind>("LO");
  const [price, setPrice] = useState("");
  const [qty, setQty] = useState("");
  const [funding, setFunding] = useState<DrillFunding>("cash");
  const [thesis, setThesis] = useState<string | null>(null);
  const [seenPick, setSeenPick] = useState(0);

  // Bấm giá ở sổ lệnh: điền giá, chuyển về LO (như khung Bước giá); xử lý trong render để không chớp
  if (pick && pick.n !== seenPick) {
    setSeenPick(pick.n);
    setKind("LO");
    setPrice(boardPriceInput(pick.price));
  }

  const lo = kind === "LO";
  const priceK = lo ? parsePrice(price) : null;
  const priceBad = lo && priceK != null && (priceK < brief.floor || priceK > brief.ceiling);
  const qtyN = Number(qty.replace(/\./g, ""));
  const qtyOk = Number.isInteger(qtyN) && qtyN > 0 && qtyN % 100 === 0;
  const effFunding: DrillFunding = side === "sell" ? "cash" : funding;
  const max = maxQty(brief, side, kind, lo ? priceK ?? brief.indicative : null, effFunding);
  const preview = qtyOk && (!lo || (priceK != null && !priceBad))
    ? previewOrder(brief, { side, kind, price: priceK, qty: qtyN, funding: effFunding }) : null;
  const zone = rttZone(preview?.rtt ?? null, brief.account);
  const ready = !locked && !busy && thesis != null && qtyOk && (!lo || (priceK != null && !priceBad));
  const missing = thesis == null ? "Chọn Luận điểm vào lệnh (phím 1–3)." : !qtyOk ? "Nhập khối lượng, bội số 100." : lo && priceK == null ? "Nhập giá cho lệnh LO." : priceBad ? `Giá phải trong ${fmtBoardPrice(brief.floor)}–${fmtBoardPrice(brief.ceiling)}.` : null;

  // Phím 1, 2, 3 chọn luận điểm (trừ khi đang gõ trong ô nhập)
  useEffect(() => {
    if (locked) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA")) return;
      const at = ["1", "2", "3"].indexOf(e.key);
      if (at >= 0 && brief.theses[at]) {
        e.preventDefault();
        setThesis(brief.theses[at].id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [locked, brief.theses]);

  const stepBy = (dir: 1 | -1) => {
    const base = priceK ?? brief.indicative;
    setPrice(boardPriceInput(stepPrice(base, dir, brief.tick_bands, brief.floor, brief.ceiling)));
  };
  const stepQty = (dir: 1 | -1) => setQty(String(Math.max(100, (qtyOk ? qtyN : 0) + dir * 100)));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || thesis == null) return;
    onSubmit({ scenario: brief.id, side, kind, price: lo ? priceK : null, qty: qtyN, funding: effFunding, thesis });
  };

  return (
    <form onSubmit={submit} aria-label="Đặt lệnh thử thách" className="game-card flex min-w-0 flex-col gap-3 rounded-2xl p-3.5 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="m-0 flex items-center gap-2 text-sm font-bold text-fg"><Crosshair className="size-4 text-game-order" aria-hidden />Đặt lệnh</h2>
        <span className="rounded border border-line-strong bg-raised px-1.5 py-px font-mono text-xs font-semibold text-muted">{brief.symbol} · {brief.exchange}</span>
      </div>
      <fieldset disabled={locked} className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
        <div role="group" aria-label="Chiều lệnh" className="grid grid-cols-2 gap-3">
          {(["buy", "sell"] as const).map((s) => (
            <button key={s} type="button" aria-pressed={side === s} onClick={() => setSide(s)}
              className={cx("h-11 cursor-pointer rounded-lg border text-sm font-semibold transition-colors",
                side === s
                  ? (s === "buy" ? "border-pos bg-pos text-on-pos" : "border-neg bg-neg text-on-neg")
                  : (s === "buy" ? "border-pos/50 bg-transparent text-pos hover:bg-pos/10" : "border-neg/50 bg-transparent text-neg hover:bg-neg/10"))}>
              {s === "buy" ? "Mua" : "Bán"}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-1 text-xs text-muted">
          <span id={`${id}-kind`}>Loại lệnh</span>
          <div role="radiogroup" aria-labelledby={`${id}-kind`} className="grid grid-cols-4 gap-1.5">
            {KINDS.map((k) => (
              <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)} title={KIND_LABEL[k]}
                className={cx("h-9 cursor-pointer rounded-lg border font-mono text-[13px] font-bold transition-colors",
                  kind === k ? "border-game-order bg-game-order/15 text-game-order" : "border-line-strong bg-sunken text-fg-2 hover:border-muted hover:text-fg")}>
                {k}
              </button>
            ))}
          </div>
          <span className="block min-h-[18px] truncate text-faint">{KIND_LABEL[kind]}{lo ? "" : ": không nhập giá, khớp theo giá của phiên"}</span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex min-w-0 flex-col gap-1 text-xs text-muted">
            <label htmlFor={`${id}-price`}>Giá (nghìn đồng)</label>
            <div className="flex">
              <button type="button" aria-label="Giảm một bước giá" disabled={!lo} onClick={() => stepBy(-1)} className={cx(STEP_BTN, "rounded-l-lg border-r-0")}>−</button>
              <input id={`${id}-price`} inputMode="decimal" autoComplete="off" disabled={!lo}
                className={cx(inputCls, "min-w-0 rounded-none text-center font-mono tabular-nums", priceBad && "border-neg focus:border-neg")}
                aria-invalid={priceBad || undefined} value={lo ? price : ""} placeholder={lo ? fmtBoardPrice(brief.indicative) : kind}
                onChange={(e) => setPrice(e.target.value)} />
              <button type="button" aria-label="Tăng một bước giá" disabled={!lo} onClick={() => stepBy(1)} className={cx(STEP_BTN, "rounded-r-lg border-l-0")}>+</button>
            </div>
            <span className="block min-h-[18px] truncate text-faint tabular-nums">
              {lo ? `Trần ${fmtBoardPrice(brief.ceiling)} · Sàn ${fmtBoardPrice(brief.floor)}` : `Khớp theo giá ${kind}`}
            </span>
          </div>
          <div className="flex min-w-0 flex-col gap-1 text-xs text-muted">
            <label htmlFor={`${id}-qty`}>Khối lượng (cổ phiếu)</label>
            <div className="flex">
              <button type="button" aria-label="Giảm 100 cổ phiếu" onClick={() => stepQty(-1)} className={cx(STEP_BTN, "rounded-l-lg border-r-0")}>−</button>
              <input id={`${id}-qty`} inputMode="numeric" autoComplete="off" placeholder="100" value={qty === "" ? "" : fmtInt(Number(qty))}
                className={cx(inputCls, "min-w-0 rounded-none text-center font-mono tabular-nums", qty !== "" && !qtyOk && "border-neg focus:border-neg")}
                aria-invalid={(qty !== "" && !qtyOk) || undefined} onChange={(e) => setQty(e.target.value.replace(/\D/g, "").slice(0, 9))} />
              <button type="button" aria-label="Tăng 100 cổ phiếu" onClick={() => stepQty(1)} className={cx(STEP_BTN, "rounded-r-lg border-l-0")}>+</button>
            </div>
            <span role="group" aria-label={side === "buy" ? "Chọn nhanh theo sức mua" : "Chọn nhanh theo cổ phiếu đang giữ"} className="flex h-[18px] items-center gap-1">
              {QUICK_PCTS.map((p) => {
                const n = quickQty(max, p);
                return (
                  <button key={p} type="button" disabled={n <= 0} onClick={() => setQty(String(n))}
                    aria-label={`${p}% ${side === "buy" ? "sức mua" : "đang giữ"}: ${fmtInt(n)} cổ phiếu`}
                    className={cx("h-[18px] flex-1 cursor-pointer rounded border font-mono text-xs leading-none tabular-nums transition-colors disabled:cursor-default disabled:opacity-40",
                      qtyOk && qtyN === n && n > 0 ? "border-muted bg-raised text-fg" : "border-line text-fg-2 hover:border-muted hover:text-fg")}>
                    {p}%
                  </button>
                );
              })}
            </span>
          </div>
        </div>

        <div className="flex min-h-6 flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-muted">
          <span className="tabular-nums">{side === "buy" ? "Tối đa" : "Đang giữ"} <b className="font-mono text-fg">{fmtInt(max)}</b> cp</span>
          <span role="radiogroup" aria-label="Nguồn vốn của lệnh mua"
            className={cx("inline-flex h-6 items-center rounded-full border border-line-strong bg-sunken p-px", side === "sell" && "opacity-50")}>
            {(["cash", "margin"] as const).map((f) => (
              <button key={f} type="button" role="radio" aria-checked={effFunding === f} disabled={side === "sell" || (f === "margin" && !brief.account.marginable)}
                onClick={() => setFunding(f)}
                className={cx("h-6 cursor-pointer rounded-full px-2.5 text-xs whitespace-nowrap transition-colors disabled:cursor-default",
                  effFunding === f ? "bg-pos/15 font-semibold text-pos" : "text-fg-2 hover:text-fg")}>
                {f === "cash" ? "Tiền mặt (100%)" : `Margin (${fmtRate(brief.account.margin_ratio_pct)})`}
              </button>
            ))}
          </span>
        </div>

        {/* Ước tính sau lệnh: luôn giữ chỗ 2 dòng */}
        <dl aria-live="polite" className="m-0 grid grid-cols-2 gap-x-3 gap-y-1 rounded-lg border border-line bg-sunken px-3 py-2 text-xs">
          <dt className="text-muted">Giá trị lệnh</dt>
          <dd className="m-0 text-right font-mono font-semibold text-fg tabular-nums">{preview ? fmtMoney(preview.value) : "—"}</dd>
          <dt className="text-muted">{side === "buy" ? "Tỷ trọng / NAV" : "Phần đang giữ"}</dt>
          <dd className="m-0 text-right font-mono font-semibold text-fg tabular-nums">{preview ? fmtWeight(preview.sizePct) : "—"}</dd>
          <dt className="text-muted">Rtt dự kiến</dt>
          <dd className={cx("m-0 text-right font-mono font-semibold tabular-nums", zone ? ZONE_TONE[zone] : "text-pos")}>
            {!preview ? "—" : zone ? `${fmtWeight(preview.rtt)} · ${ZONE_LABEL[zone]}` : "Không vay · An toàn"}
          </dd>
          <dt className="text-muted">Vay Margin</dt>
          <dd className="m-0 text-right font-mono font-semibold text-fg tabular-nums">{preview ? fmtMoney(preview.borrow) : "—"}</dd>
        </dl>

        <div className="flex flex-col gap-1.5">
          <span id={`${id}-thesis`} className="text-xs font-semibold text-fg">Luận điểm vào lệnh <span className="font-normal text-muted">(bắt buộc)</span></span>
          <div role="radiogroup" aria-labelledby={`${id}-thesis`} className="flex flex-col gap-1.5">
            {brief.theses.map((t, i) => (
              <button key={t.id} type="button" role="radio" aria-checked={thesis === t.id} onClick={() => setThesis(t.id)}
                className={cx("flex cursor-pointer items-start gap-2.5 rounded-lg border p-2 text-left text-[13px] leading-snug transition-colors",
                  thesis === t.id ? "border-game-order bg-game-order/10 text-fg" : "border-line bg-sunken text-fg-2 hover:border-line-strong hover:text-fg")}>
                <kbd className={cx("grid size-6 shrink-0 place-items-center rounded-md border font-mono text-xs font-bold shadow-[0_2px_0_var(--color-game-shadow)]",
                  thesis === t.id ? "border-game-order bg-game-order text-bg" : "border-line-strong bg-game-elev-3 text-fg-2")}>{i + 1}</kbd>
                <span>{t.text}</span>
              </button>
            ))}
          </div>
        </div>
      </fieldset>

      <p role={error ? "alert" : undefined} className={cx("m-0 flex min-h-5 items-start gap-1.5 text-xs", error ? "text-neg" : "text-muted")}>
        {error ? <><TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden />{error}</> : locked ? " " : missing ?? "Sẵn sàng. Bấm xác nhận để nhận bảng chấm."}
      </p>
      <button type="submit" disabled={!ready}
        className={cx("inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-lg text-sm font-bold transition-[filter,transform] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-45",
          side === "buy" ? "bg-pos text-on-pos hover:brightness-110" : "bg-neg text-on-neg hover:brightness-110")}>
        {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
        Xác nhận Đặt lệnh Thử Thách
      </button>
    </form>
  );
}
