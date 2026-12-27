// Ô chỉ số: nhãn kèm (?) giải thích, số chính và dòng nhỏ bên dưới (tab Tổng quan của Phân tích cơ bản).
import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";

export function Metric({ label, help, wrap = false, sub, id, children }: {
  label: string; help: string; /** hai số trong một ô: xuống dòng thay vì cắt khi khung hẹp */ wrap?: boolean;
  /** dòng nhỏ dưới số chính */ sub?: React.ReactNode;
  /** id của ô, để trang Phân tích cơ bản cuộn tới khi mở từ bài học */ id?: string; children: React.ReactNode;
}) {
  return (
    <div id={id} className="flex min-w-0 flex-col gap-1 rounded-lg bg-sunken px-3 py-3">
      <dt className="flex items-center gap-1 text-xs text-muted">
        {label}
        <HelpTip term={label} float>{help}</HelpTip>
      </dt>
      <dd className={cx("m-0 font-mono text-base font-semibold text-fg tabular-nums",
        wrap ? "flex flex-wrap items-baseline gap-x-3" : "truncate")}>
        {children}
        {sub && <span title={typeof sub === "string" ? sub : undefined} className="block truncate text-xs font-normal text-muted">{sub}</span>}
      </dd>
    </div>
  );
}
