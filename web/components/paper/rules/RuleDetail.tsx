"use client";

// Ngăn chi tiết một mã của tab Quy tắc bán: bốn số của vị thế, thanh mức kích hoạt, bảng quy tắc (Sửa, Xóa) và nút mở phiếu
// bán. Rộng thì bảng năm cột, hẹp thì mỗi quy tắc hai hàng (container query theo bề rộng ngăn, không theo màn hình).
import { ArrowRight, Pencil, Plus, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { fmtBoardPrice, fmtDec2, fmtInt, fmtMoney, fmtPct2 } from "@/lib/format";
import type { PaperRulesPosition, RuleCatalogGroup, RuleItem } from "@/lib/types";
import { pnlTone } from "../labels";
import { metTone, ruleRow, sortRules, type RuleRow } from "./ruleView";
import { TriggerScale } from "./TriggerScale";

export const RULE_BTN = "inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3.5 text-[13px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos disabled:cursor-not-allowed disabled:opacity-50";
export const RULE_BTN_GHOST = cx(RULE_BTN, "border border-line-strong bg-surface text-fg hover:enabled:border-muted hover:enabled:bg-raised");
const RULE_BTN_MAIN = cx(RULE_BTN, "bg-pos text-on-pos hover:enabled:bg-pos-hover");

const ROW = "grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-2.5 gap-y-1.5 @min-[480px]/detail:grid-cols-[1.45fr_0.95fr_1fr_1.1fr_76px]";

export function RuleDetail({ p, catalog, max, locked, onAdd, onEdit, onRemove, onSell }: {
  p: PaperRulesPosition;
  catalog: RuleCatalogGroup[];
  max: number;
  /** Đang đổi tài khoản hoặc tài khoản giải đã đóng: không thêm, sửa, xóa, đặt lệnh */
  locked: boolean;
  onAdd: () => void;
  onEdit: (r: RuleItem) => void;
  onRemove: (r: RuleItem) => void;
  onSell: () => void;
}) {
  const rows = sortRules(p).map((r) => ruleRow(r, p, catalog));
  const full = p.rules.length >= max;
  const priced = rows.some((r) => r.trigger != null);
  return (
    <article aria-labelledby="paper-rules-symbol" className="@container/detail min-w-0 p-4 @min-[680px]/rules:px-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-baseline gap-2.5">
          <h3 id="paper-rules-symbol" className="m-0 text-xl leading-8 font-semibold">{p.symbol}</h3>
          {p.name && <span className="truncate text-[13px] text-muted">{p.name}</span>}
        </div>
        {!locked && (
          <button type="button" onClick={onAdd} disabled={full} aria-describedby={full ? "paper-rules-full" : undefined} className={RULE_BTN_MAIN}>
            <Plus aria-hidden="true" className="size-4" /> {rows.length ? "Thêm quy tắc" : "Thiết lập quy tắc"}
          </button>
        )}
      </div>
      {full && !locked && <p id="paper-rules-full" className="mt-1.5 mb-0 text-xs text-muted">Đã đủ {fmtInt(max)} quy tắc cho mã này: xóa bớt để thêm.</p>}

      <dl className="my-4 grid grid-cols-2 gap-x-3 gap-y-3 @min-[480px]/detail:grid-cols-[1fr_0.9fr_1.25fr_1.35fr]">
        <Stat label="Giá đóng cửa">{fmtBoardPrice(p.close)}</Stat>
        <Stat label="Giá vốn" bar>{fmtBoardPrice(p.avg_cost)}</Stat>
        <Stat label="Khả dụng / Tổng cp" bar="wide">{fmtInt(p.available)} / {fmtInt(p.quantity)}</Stat>
        <Stat label="Lãi/lỗ tạm tính" bar tone={pnlTone(p.pnl_vnd)}>
          {fmtMoney(p.pnl_vnd, true)}{" "}{p.pnl_pct != null && <span className="text-[13px] font-medium whitespace-nowrap">({fmtPct2(p.pnl_pct)})</span>}
        </Stat>
      </dl>

      {rows.length === 0 ? (
        <div className="px-4 py-9 text-center text-sm text-muted">
          <h4 className="m-0 mb-1.5 text-base font-semibold text-fg">Chưa thiết lập quy tắc cho {p.symbol}</h4>
          <p className="m-0">Thêm điều kiện theo giá vốn, đường trung bình hoặc mức giá để theo dõi trạng thái tại phiên đóng cửa.</p>
        </div>
      ) : (
        <>
          {priced && p.close != null && (
            <div className="mb-5 rounded-[10px] border border-line bg-sunken px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <h4 className="m-0 text-sm font-semibold">Các mức kích hoạt</h4>
                <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                  <span aria-hidden="true" className="h-3.5 w-0.5 bg-muted" /> Giá vốn · Nghìn đồng/cp
                </span>
              </div>
              <TriggerScale close={p.close} cost={p.avg_cost} rows={rows} />
              <Summary rows={rows} />
            </div>
          )}
          <h4 className="m-0 text-[15px] font-semibold">Quy tắc của {p.symbol} <span className="text-[13px] font-medium text-muted tabular-nums">({fmtInt(rows.length)})</span></h4>
          <div aria-hidden="true" className={cx(ROW, "border-b border-line py-2.5 text-xs text-muted @max-[480px]/detail:hidden")}>
            <span>Điều kiện</span><span>Trạng thái</span><span className="text-right">Ngưỡng giá</span><span className="text-right">Lãi/lỗ tại ngưỡng</span><span />
          </div>
          <ul className="m-0 list-none p-0" aria-label={`Quy tắc bán của ${p.symbol}`}>
            {rows.map((r) => <RuleLine key={r.rule.key} r={r} symbol={p.symbol} locked={locked} onEdit={() => onEdit(r.rule)} onRemove={() => onRemove(r.rule)} />)}
          </ul>
        </>
      )}

      <div className="flex flex-col gap-3 pt-4 @min-[480px]/detail:flex-row @min-[480px]/detail:items-center @min-[480px]/detail:justify-between">
        <p className="m-0 text-xs text-muted">
          {rows.length > 0 && <>Lãi/lỗ tính trên {fmtInt(p.quantity)} cp, chưa trừ phí bán và thuế. </>}
          {p.available <= 0 && "Chưa có cổ phiếu khả dụng."}
        </p>
        {!locked && (
          <button type="button" onClick={onSell} disabled={p.available <= 0} className={cx(RULE_BTN_GHOST, "flex-none")}>
            Mở phiếu bán {p.symbol} <ArrowRight aria-hidden="true" className="size-4" />
          </button>
        )}
      </div>
    </article>
  );
}

/** Một số của vị thế; `bar`: vạch ngăn bên trái (`wide`: chỉ khi bốn số nằm một hàng). */
function Stat({ label, bar = false, tone, children }: { label: string; bar?: boolean | "wide"; tone?: string; children: ReactNode }) {
  return (
    <div className={cx("min-w-0", bar === "wide" ? "@min-[480px]/detail:border-l @min-[480px]/detail:border-line @min-[480px]/detail:pl-3 @min-[600px]/detail:pl-4" : bar && "border-l border-line pl-3 @min-[480px]/detail:pl-3 @min-[600px]/detail:pl-4")}>
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className={cx("m-0 mt-0.5 text-[15px] font-semibold tabular-nums @min-[600px]/detail:text-[17px]", tone)}>{children}</dd>
    </div>
  );
}

/** Câu dưới thanh: quy tắc nào đã đạt, hoặc ngưỡng gần giá đóng cửa nhất. */
function Summary({ rows }: { rows: RuleRow[] }) {
  const met = rows.filter((r) => r.rule.met);
  const next = rows.find((r) => r.trigger != null && r.rule.gap_pct != null);
  return (
    <p className="m-0 text-[13px] text-muted tabular-nums">
      {met.length > 0 ? (
        <><b className={cx("font-semibold", metTone(met[0].rule))}>{fmtInt(met.length)} / {fmtInt(rows.length)} quy tắc đã đạt.</b> {met.map((r) => r.name).join(", ")}.</>
      ) : next ? (
        <>Ngưỡng gần nhất {fmtBoardPrice(next.trigger)}, cách giá đóng cửa {fmtDec2(Math.abs(next.rule.gap_pct as number))}%.</>
      ) : "Chưa có quy tắc nào đạt."}
    </p>
  );
}

function RuleLine({ r, symbol, locked, onEdit, onRemove }: { r: RuleRow; symbol: string; locked: boolean; onEdit: () => void; onRemove: () => void }) {
  return (
    <li className={cx(ROW, "border-b border-line py-3 text-sm tabular-nums")}>
      <div className="col-span-2 min-w-0 @min-[480px]/detail:col-span-1">
        <div className="font-semibold" title={r.rule.label}>{r.name}</div>
        <div className="text-xs text-muted">{r.basis}</div>
      </div>
      <span className="justify-self-end @min-[480px]/detail:justify-self-start"><RuleBadge {...r.badge} /></span>
      <div className="min-w-0 @min-[480px]/detail:text-right">
        <span className="sr-only">Ngưỡng giá </span>
        <div className="font-semibold">{r.level}</div>
        <div className="text-xs text-muted">{r.gap}</div>
      </div>
      <div className="text-right">
        <div className="text-xs text-muted @min-[480px]/detail:sr-only">Lãi/lỗ tại ngưỡng</div>
        <div className={r.pnl == null ? "text-muted" : pnlTone(r.pnl)}>{fmtMoney(r.pnl, true)}</div>
      </div>
      <div className="flex justify-end">{!locked && <RuleActions rule={r.rule} symbol={symbol} onEdit={onEdit} onRemove={onRemove} />}</div>
    </li>
  );
}

/** Nhãn trạng thái: chấm và chữ cùng màu, nền là chính màu đó pha nhạt. */
export function RuleBadge({ text, tone, title }: { text: string; tone: string; title?: string }) {
  return (
    <span title={title} className={cx("inline-flex items-center gap-1.5 rounded-md bg-current/10 px-2 py-1 text-xs leading-4 font-semibold whitespace-nowrap", tone)}>
      <Dot /> {text}
    </span>
  );
}

export const Dot = () => <span aria-hidden="true" className="inline-block size-[7px] flex-none rounded-full bg-current" />;

/** Sửa, Xóa: chỉ biểu tượng, tên đầy đủ ở aria-label và chú thích. */
export function RuleActions({ rule, symbol, onEdit, onRemove }: { rule: RuleItem; symbol: string; onEdit: () => void; onRemove: () => void }) {
  const btn = "grid size-9 cursor-pointer place-items-center rounded-md text-muted transition-colors hover:bg-raised focus-visible:outline-2 focus-visible:outline-pos";
  return (
    <span className="flex flex-none">
      <button type="button" onClick={onEdit} title="Sửa" aria-label={`Sửa quy tắc ${rule.label} của ${symbol}`} className={cx(btn, "hover:text-fg")}><Pencil aria-hidden="true" className="size-4" /></button>
      <button type="button" onClick={onRemove} title="Xóa" aria-label={`Xóa quy tắc ${rule.label} của ${symbol}`} className={cx(btn, "hover:text-neg")}><Trash2 aria-hidden="true" className="size-4" /></button>
    </span>
  );
}
