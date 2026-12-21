import { Info } from "lucide-react";

/** Ghi chú (khung tuần...) và cảnh báo tự động của engine: một dải mỏng để không chiếm chỗ của biểu đồ. Ẩn khi không có gì. */
export function Banner({ notices, warnings }: { notices: string[]; warnings: string[] }) {
  if (!notices.length && !warnings.length) return null;
  return (
    <div role="note" className="flex items-start gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs leading-5 text-fg-2">
      <Info aria-hidden="true" className="mt-0.5 size-3.5 flex-none text-muted" strokeWidth={2} />
      <div className="flex min-w-0 flex-col">
        {notices.map((t) => (
          <span key={t}>{t}</span>
        ))}
        {warnings.map((t) => (
          <span key={t} className="text-event">Cảnh báo: {t}</span>
        ))}
      </div>
    </div>
  );
}
