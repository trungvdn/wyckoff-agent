// Hai thẻ kịch bản dưới biểu đồ (mockup Wyckoff Pro V4), ẩn tới khi bấm Hiện hai kịch bản: bấm thẻ để vẽ hoặc ẩn đường minh họa; hàng nút dưới thẻ mở căn cứ chấm điểm (có mũi
// tên), bật tắt đường (có công tắc) và đặt cảnh báo. Điểm hỗ trợ, trạng thái, điều kiện do server viết (`pro.scenarios`); điểm không phải xác suất.
import { cx } from "@/components/ui/Card";
import { fmtInt, fmtPct2, fmtPrice } from "@/lib/format";
import type { ProScenario } from "@/lib/types";
import { ProIcon } from "./ProIcon";
import css from "./Pro.module.css";

export function ScenarioCards({ open, items, active, onToggle, onBasis, onAlert }: {
  /** Mặc định đóng; ở màn hẹp mục Kịch bản của thanh chuyển luôn hiện thẻ */
  open: boolean;
  items: ProScenario[]; active: Record<ProScenario["id"], boolean>;
  onToggle: (id: ProScenario["id"]) => void; onBasis: (id: ProScenario["id"]) => void; onAlert: (s: ProScenario) => void;
}) {
  return (
    <div className={css.cases} data-open={open} role="group" aria-label="Kịch bản giá">
      {items.map((s) => {
        const on = active[s.id];
        const gap = s.checks?.[0]?.gap_pct;
        return (
          <div key={s.id} data-id={s.id} data-on={on} className={css.case}>
            <button type="button" data-id={s.id} aria-pressed={on} title={on ? "Ẩn đường minh họa" : "Vẽ đường minh họa trên biểu đồ"} onClick={() => onToggle(s.id)} className={css.caseMain}>
              <span className={css.between}>
                <span className={css.row}>
                  <b><ProIcon name={s.id} size={18} />{s.title}</b>
                  <span className={cx(css.badge, s.rank === "Ưu tiên" && css.climax)}>{s.rank}</span>
                </span>
                <span className={css.score} title="Điểm hỗ trợ theo quy tắc, không phải xác suất">{fmtInt(s.score)}<small>/100</small></span>
              </span>
              <span className={css.scoreRow}>Điểm hỗ trợ theo quy tắc<span aria-hidden="true" className={css.scoreBar} data-id={s.id}><span style={{ width: `${s.score}%` }} /></span></span>
              <span className={css.caseCopy}>
                <span>{s.status ?? "Chờ xác nhận"}</span>
                <span>Đóng cửa {s.id === "up" ? "trên" : "dưới"} <b>{fmtPrice(s.level)}</b>{gap != null && <small title="Khoảng cách từ giá đóng cửa gần nhất tới mốc"> ({gap === 0 ? "đúng mốc" : fmtPct2(gap)})</small>}</span>
                <span>Khối lượng</span><span>{s.volume}</span>
              </span>
            </button>
            <div className={css.caseFoot}>
              <button type="button" aria-haspopup="dialog" aria-label={`Căn cứ chấm điểm ${s.title}`} onClick={() => onBasis(s.id)}><ProIcon name="layers" size={15} />Căn cứ<span aria-hidden="true">›</span></button>
              <button type="button" data-chosen={on} aria-label={`${on ? "Ẩn" : "Vẽ"} đường ${s.title}`} onClick={() => onToggle(s.id)}><span aria-hidden="true" className={css.switch} />{on ? "Ẩn đường" : "Vẽ đường"}</button>
              <button type="button" aria-haspopup="dialog" aria-label={`Đặt cảnh báo ${s.title}`} onClick={() => onAlert(s)}><ProIcon name="bell" size={15} />Cảnh báo</button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
