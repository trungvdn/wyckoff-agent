// Dấu trạng thái sự kiện theo mô hình thống nhất (insight.ts): Phát hiện, Đang hình thành, Xác nhận, Vô hiệu sau ghi
// nhận, Bác bỏ. Dùng chung cho Event Explorer, cột Sự kiện, Chi tiết sự kiện và Báo cáo để một sự kiện có cùng nhãn ở
// mọi nơi.
import { cx } from "@/components/ui/Card";
import { STATE_DOT, STATE_HELP, STATE_LABEL, STATE_SHORT, STATE_TEXT, type EventState } from "./insight";

export function StateMark({ state, short = false, className }: { state: EventState; short?: boolean; className?: string }) {
  return (
    <span title={STATE_HELP[state]} className={cx("inline-flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap", STATE_TEXT[state], className)}>
      <span aria-hidden="true" className={cx("size-1.5 flex-none rounded-full", STATE_DOT[state])} />
      {short ? STATE_SHORT[state] : STATE_LABEL[state]}
    </span>
  );
}
