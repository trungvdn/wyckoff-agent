"use client";

// Hộp Đánh giá kịch bản (mockup Wyckoff Pro V4): điểm hỗ trợ của từng hướng, bốn tín hiệu đã cộng trừ, điều kiện xác nhận, bác bỏ và phần
// còn phải chờ kèm số hiện tại.
// Điểm, tín hiệu do server tính (`pro.factors`, wyckoff/web/wyckoff_pro.py); hộp luôn nói rõ điểm không phải xác suất.
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import type { ProScenario, WyckoffPro } from "@/lib/types";
import { CheckList } from "./CheckList";
import { ProDialog } from "./ProDialog";
import { ProIcon } from "./ProIcon";
import css from "./Pro.module.css";

const HEADING: Record<string, string> = { "Ưu tiên": "KỊCH BẢN ƯU TIÊN", "Thay thế": "KỊCH BẢN THAY THẾ", "Cân bằng": "HAI HƯỚNG CÂN BẰNG" };
const points = (x: number) => (x === 0 ? "0" : `${x > 0 ? "+" : "−"}${fmtInt(Math.abs(x))}`);

export function EvaluationDialog({ sub, pro: p, shown, onPick, onDraw, onAlert, onClose }: {
  sub: string; pro: WyckoffPro; shown: ProScenario["id"];
  onPick: (id: ProScenario["id"]) => void; onDraw: (id: ProScenario["id"]) => void; onAlert: (s: ProScenario) => void; onClose: () => void;
}) {
  const s = p.scenarios.find((x) => x.id === shown) ?? p.scenarios[0];
  const sign = s.id === "down" ? 1 : -1;
  const tone = s.id === "down" ? "text-neg" : "text-pos";
  return (
    <ProDialog variant="panel" icon="layers" title="Đánh giá kịch bản" sub={sub} badge="Theo quy tắc" onClose={onClose} foot={(
      <>
        <button type="button" onClick={() => onDraw(s.id)} className={css.primary}><ProIcon name="chart" />Vẽ lên biểu đồ</button>
        <button type="button" onClick={() => onAlert(s)} className={css.outline}><ProIcon name="bell" />Đặt ngưỡng giá</button>
      </>
    )}>
      <div role="group" aria-label="Chọn kịch bản" className={css.choices}>
        {p.scenarios.map((x) => <button key={x.id} type="button" data-side={x.id} data-autofocus={x.id === shown || undefined} aria-pressed={x.id === s.id} onClick={() => onPick(x.id)}>{x.title} · {fmtInt(x.score)}/100</button>)}
      </div>
      <div className={css.between}>
        <span className={css.eyebrow}>{HEADING[s.rank]}</span>
        <strong className={cx("text-[23px] leading-tight", tone)}>{fmtInt(s.score)}/100</strong>
      </div>
      <div aria-hidden="true" className={css.scoreBar} data-id={s.id}><div style={{ width: `${s.score}%` }} /></div>
      <p className="my-3 text-[13px]">Điểm hỗ trợ theo quy tắc, bắt đầu từ 50. Mỗi tín hiệu cộng điểm cho hướng phù hợp và trừ cùng số điểm ở hướng đối diện.</p>
      <ul className={css.criteria}>
        {p.factors.map((f) => {
          const x = f.down * sign;
          return (
            <li key={f.key} className={css.between}>
              <span><b>{f.label}</b> <small>{f.value}</small></span>
              <strong className={x > 0 ? tone : "text-muted"}>{points(x)} điểm</strong>
            </li>
          );
        })}
      </ul>
      <div className={css.rulePair}>
        <div className={css.mini}><b className="text-pos">Điều kiện xác nhận</b>{s.confirm}</div>
        <div className={css.mini}><b className="text-neg">Điều kiện bác bỏ</b>{s.reject}</div>
      </div>
      {s.checks && (
        <section aria-label="Còn phải chờ" className={css.waiting}>
          <b className="text-fg">Còn phải chờ · {s.status}</b>
          <CheckList items={s.checks} wide />
        </section>
      )}
      <details>
        <summary className={css.link}>Quy tắc chấm điểm</summary>
        <p className="my-2 text-[13px]">
          Đóng cửa ngoài vùng giá được 12 điểm theo hướng phá biên. Biến động 5 {p.unit} được 8 điểm theo hướng tăng hoặc giảm. Khi khối lượng vượt {p.avg_label}, hướng thân nến được 6 điểm.
          Hướng chiếm hơn 50% khối lượng trong 10 {p.unit} được 4 điểm. Tín hiệu trung tính hoặc chưa đủ dữ liệu nhận 0 điểm.
        </p>
      </details>
      <p className={cx(css.small, "mt-3 mb-0!")}>Trọng số đặt theo quy ước. Đo trên dữ liệu lịch sử, hướng có điểm cao không đi đúng nhiều hơn mức nền. Điểm hỗ trợ chỉ cho biết các tín hiệu hiện có đang nghiêng về đâu, không phải xác suất xảy ra, không phải khuyến nghị đầu tư.</p>
    </ProDialog>
  );
}
