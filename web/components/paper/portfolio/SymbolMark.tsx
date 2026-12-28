// Biểu tượng tròn của mã ở bảng Vị thế. Mã có file trong public/images/co-phieu/ thì dùng hình đó, mã khác hiện chữ của mã.
// Thêm hình: đặt <MÃ>.svg (khung vuông, nền tròn) vào thư mục trên rồi thêm mã vào MARKS.
import { cx } from "@/components/ui/Card";
import css from "./Portfolio.module.css";

const MARKS = new Set(["VCB", "VRE", "VNM", "HPG", "TCB"]);

export function SymbolMark({ symbol }: { symbol: string }) {
  if (MARKS.has(symbol)) {
    // eslint-disable-next-line @next/next/no-img-element -- SVG vài trăm byte, không cần bộ tối ưu ảnh
    return <img src={`/images/co-phieu/${symbol}.svg`} alt="" width={37} height={37} className={css.mark} />;
  }
  return <span aria-hidden="true" className={cx(css.mark, css.monogram)}>{symbol.slice(0, 3)}</span>;
}
