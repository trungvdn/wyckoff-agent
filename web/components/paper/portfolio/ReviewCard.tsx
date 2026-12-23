// Khối Cần xem lại: chỉ dựa trên quy tắc người dùng tự đặt, câu mô tả trạng thái, không khuyên bán.
import { Card, cx } from "@/components/ui/Card";
import { fmtBoardPrice, fmtMoney } from "@/lib/format";
import type { PaperReviewItem } from "@/lib/types";
import { Title } from "../assets/parts";

const DOT: Record<PaperReviewItem["kind"], string> = { loss_met: "bg-neg", profit_met: "bg-pos", loss_near: "bg-event", profit_near: "bg-event", unchecked: "bg-muted", no_loss: "bg-muted" };

function text(x: PaperReviewItem) {
  if (x.kind === "no_loss") return `chưa có quy tắc chốt lỗ, tổng giá trị ${fmtMoney(x.value)}.`;
  if (x.kind === "unchecked") return "chưa chấm được quy tắc bán vì thiếu dữ liệu giá, thử tải lại sau.";
  const side = x.kind.startsWith("loss") ? "chốt lỗ" : "chốt lãi";
  const level = x.trigger != null ? `, mức kích hoạt ${fmtBoardPrice(x.trigger)}` : "";
  return `${x.kind.endsWith("met") ? "đạt" : "gần đạt"} quy tắc ${side} của bạn${x.label ? `: ${x.label}` : ""}${level}.`;
}

export function ReviewCard({ items, closed, onShow, onRule }: { items: PaperReviewItem[]; closed: boolean; onShow: (symbol: string) => void; onRule: (symbol: string) => void }) {
  return (
    <Card labelledBy="paper-review-h" className="gap-1">
      <Title id="paper-review-h" help="Theo quy tắc bán bạn tự đặt, chấm bằng giá đóng cửa của phiên gần nhất. Hệ thống không tự bán.">Cần xem lại</Title>
      {items.length === 0 ? <p className="m-0 pt-1 text-sm text-muted">Mọi mã đều có quy tắc chốt lỗ, chưa quy tắc nào đạt hay gần đạt.</p> : (
        <ul className="m-0 list-none p-0">
          {items.map((x) => {
            const first = x.symbols[0], set = x.kind === "no_loss" && !closed;
            return (
              <li key={x.kind + first} className="flex items-center gap-3 border-t border-line py-2.5 first:border-t-0 max-sm:flex-wrap">
                <span aria-hidden="true" className={cx("size-2.5 flex-none rounded-full", DOT[x.kind])} />
                <p className="m-0 min-w-0 flex-1 text-sm text-fg-2 tabular-nums"><strong className="font-semibold text-fg">{x.symbols.join(", ")}</strong> {text(x)}</p>
                <button type="button" onClick={() => (set ? onRule(first) : onShow(first))}
                  className="h-9 flex-none cursor-pointer rounded-lg border border-line-strong px-3 text-[13px] font-semibold text-fg transition-colors hover:border-muted focus-visible:outline-2 focus-visible:outline-pos max-sm:ml-[22px] max-sm:h-10">
                  {set ? `Đặt cho ${first}` : `Xem ${first}`}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
