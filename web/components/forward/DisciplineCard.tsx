// Kỷ luật bán (#62): lệnh chốt khi quy tắc đã đạt (đúng lúc hay chậm, tách quy tắc chốt lỗ và chốt lãi), chốt trước khi
// quy tắc đạt, không có quy tắc theo giá; vị thế đang giữ đã đạt quy tắc mà chưa chốt. Mọi con số lấy từ API (`summary.
// discipline`); giao diện chỉ định dạng. Chỉ mô tả kết quả, không phải khuyến nghị mua bán.
import { Card, cx } from "@/components/ui/Card";
import { fmtDec1, fmtInt, fmtMillion, fmtPct2 } from "@/lib/format";
import type { Discipline, DisciplineSide } from "@/lib/types";

const signColor = (x: number | null | undefined) => (x == null || x === 0 ? "text-muted" : x < 0 ? "text-neg" : "text-pos");
const SIDE_RULE = { loss: "Quy tắc chốt lỗ", profit: "Quy tắc chốt lãi" } as const;

function Row({ label, count, children, indent }: { label: string; count: number; children?: React.ReactNode; indent?: boolean }) {
  return (
    <div className={cx("grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-0.5 py-2 sm:grid-cols-[230px_70px_minmax(0,1fr)]", indent && "sm:pl-4")}>
      <span className={indent ? "text-fg-2" : "font-medium"}>{label}</span>
      <span className="text-right font-mono tabular-nums sm:text-left">{fmtInt(count)} lệnh</span>
      <span className="col-span-2 flex flex-col gap-0.5 text-[13px] text-muted sm:col-span-1">{children}</span>
    </div>
  );
}

function SideRow({ side, s, min }: { side: "loss" | "profit"; s: DisciplineSide; min: number }) {
  if (s.n === 0) return null;
  return (
    <Row label={SIDE_RULE[side]} count={s.n} indent>
      <span>
        Đúng lúc {fmtInt(s.on_time)} · chậm {fmtInt(s.late)}
        {s.mean_lag != null ? (
          <> · chậm trung bình <span className="font-mono text-fg tabular-nums">{fmtDec1(s.mean_lag)}</span> phiên</>
        ) : (
          s.max_lag != null && s.max_lag > 0 && <> · lâu nhất {fmtInt(s.max_lag)} phiên</>
        )}
      </span>
      {s.vs_rule.n > 0 && (
        <span>
          So với bán ngay khi quy tắc đạt:{" "}
          {s.vs_rule.mean_diff_pct != null ? (
            <>
              <span className={cx("font-mono font-semibold tabular-nums", signColor(s.vs_rule.mean_diff_pct))}>{fmtPct2(s.vs_rule.mean_diff_pct)}</span>{" "}
              <span className={cx("font-mono tabular-nums", signColor(s.vs_rule.total_diff_value))}>({fmtMillion(s.vs_rule.total_diff_value, true)})</span>
            </>
          ) : (
            <>hơn {fmtInt(s.vs_rule.better)}, kém {fmtInt(s.vs_rule.worse)} lệnh (dưới {fmtInt(min)} lệnh chưa tính trung bình)</>
          )}
        </span>
      )}
    </Row>
  );
}

export function DisciplineCard({ d }: { d: Discipline }) {
  const pending = (["loss", "profit"] as const).filter((side) => d.pending[side].n > 0);
  if (d.sold === 0 && pending.length === 0) return null;
  const hold = d.before.vs_hold_now;
  return (
    <Card labelledBy="discipline-h">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="discipline-h" className="m-0 text-sm font-semibold">Kỷ luật bán</h2>
        <span className="text-[13px] text-muted">{fmtInt(d.sold)} lệnh chốt</span>
      </div>
      {d.sold > 0 && (
        <div className="flex flex-col divide-y divide-line border-y border-line text-sm">
          <Row label="Chốt khi quy tắc đã đạt" count={d.after.n}>
            {d.after.n > 0 && <span>Đúng lúc {fmtInt(d.after.on_time)} · chậm {fmtInt(d.after.late)}</span>}
          </Row>
          <SideRow side="loss" s={d.after.by_side.loss} min={d.min_for_mean} />
          <SideRow side="profit" s={d.after.by_side.profit} min={d.min_for_mean} />
          <Row label="Chốt trước khi quy tắc đạt" count={d.before.n}>
            {hold.n > 0 && (
              <span>
                So với giữ tiếp tới nay:{" "}
                {hold.mean_diff_pct != null ? (
                  <span className={cx("font-mono font-semibold tabular-nums", signColor(hold.mean_diff_pct))}>{fmtPct2(hold.mean_diff_pct)}</span>
                ) : (
                  <>hơn {fmtInt(hold.better)}, kém {fmtInt(hold.worse)} lệnh</>
                )}
              </span>
            )}
          </Row>
          {d.no_rule > 0 && <Row label="Không có quy tắc theo giá" count={d.no_rule} />}
        </div>
      )}
      {pending.length > 0 && (
        <p className="m-0 text-[13px] text-fg-2">
          Đang giữ:{" "}
          {pending.map((side, i) => (
            <span key={side}>
              {i > 0 && "; "}
              <span className={cx("font-semibold", side === "loss" ? "text-neg" : "text-pos")}>{fmtInt(d.pending[side].n)}</span> vị thế đã đạt{" "}
              {SIDE_RULE[side].toLowerCase()}, lâu nhất {fmtInt(d.pending[side].max_lag)} phiên chưa chốt
            </span>
          ))}
          .
        </p>
      )}
      <p className="m-0 text-xs text-faint">
        Đúng lúc: chốt cùng phiên quy tắc đạt hoặc phiên ngay sau đó. Chênh lệch dương: lệnh chốt có lợi hơn. Chỉ xét quy tắc theo giá;
        trung bình tính khi có từ {fmtInt(d.min_for_mean)} lệnh. Đây là mô tả các lệnh đã ghi, không phải khuyến nghị mua bán.
      </p>
    </Card>
  );
}
