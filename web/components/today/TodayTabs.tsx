"use client";

// Hàng tab trong một thẻ của trang Hôm nay (Giải đấu / Khóa học). Nội dung từng tab do server dựng sẵn, tab chỉ đổi phần hiện.
import { useId, useState, type ReactNode } from "react";
import { UnderlineTabs } from "@/components/ui/UnderlineTabs";

export function TodayTabs({ label, tabs }: { label: string; tabs: { id: string; label: string; content: ReactNode }[] }) {
  const [active, setActive] = useState(tabs[0]?.id);
  const uid = useId();
  if (tabs.length === 1) return <>{tabs[0].content}</>;
  return (
    <div className="flex flex-1 flex-col gap-4">
      <UnderlineTabs
        label={label}
        tabs={tabs.map((t) => ({ key: t.id, label: t.label, active: t.id === active, id: `${uid}-${t.id}-tab`, controls: `${uid}-${t.id}-panel`, onClick: () => setActive(t.id) }))}
      />
      {tabs.map((t) => (
        <div key={t.id} id={`${uid}-${t.id}-panel`} role="tabpanel" aria-labelledby={`${uid}-${t.id}-tab`} hidden={t.id !== active} className="flex-1">
          {t.content}
        </div>
      ))}
    </div>
  );
}
