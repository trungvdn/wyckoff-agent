"use client";

// Dòng thông báo quan trọng của trang, nằm giữa thanh menu và tiêu đề trang (lib/pageNotices.ts). Không bắt buộc: không
// có thông báo cho trang thì không vẽ gì. Nút X tắt thông báo, lựa chọn nhớ trong localStorage theo `id` thông báo.
import { Info, TriangleAlert, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { cx } from "@/components/ui/Card";
import { sharedSession } from "@/lib/api";
import { isBarePage, pageFrameClass } from "@/lib/market";
import { noticeFor } from "@/lib/pageNotices";

const KEY = "wyckoff_notices_dismissed";
const EVENT = "wyckoff:notices";

function readDismissed(): string {
  try { return localStorage.getItem(KEY) ?? "[]"; } catch { return "[]"; }
}
function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => { window.removeEventListener(EVENT, cb); window.removeEventListener("storage", cb); };
}
function dismiss(id: string) {
  try {
    const ids: string[] = JSON.parse(readDismissed());
    if (!ids.includes(id)) localStorage.setItem(KEY, JSON.stringify([...ids, id]));
  } catch { /* trình duyệt chặn lưu: thông báo tắt trong lần xem này thôi */ }
  window.dispatchEvent(new Event(EVENT));
}

export function PageNotice() {
  const pathname = usePathname();
  const [demoOnly, setDemoOnly] = useState(false);
  // Trước khi hydrate coi như đã tắt hết: không vẽ thông báo ở phía server, tránh lệch HTML
  const dismissed = useSyncExternalStore(subscribe, readDismissed, () => null);
  // Theo mục đang mở, không theo từng đường dẫn: đổi tab trong Đầu tư giả lập không hỏi lại phiên
  const bare = isBarePage(pathname);
  const section = pathname.split("/")[1];
  useEffect(() => {
    if (bare) return;
    let alive = true;
    sharedSession().then((s) => { if (alive) setDemoOnly(!!s.analysis_demo_only); }).catch(() => {});
    return () => { alive = false; };
  }, [bare, section]);
  if (dismissed === null || bare) return null;
  const notice = noticeFor({ pathname, demoOnly });
  if (!notice) return null;
  let ids: string[] = [];
  try { ids = JSON.parse(dismissed); } catch { /* giá trị hỏng: coi như chưa tắt */ }
  if (ids.includes(notice.id)) return null;
  const warn = notice.tone === "warn";
  const Icon = warn ? TriangleAlert : Info;
  return (
    <div
      role="note"
      className={cx(
        "flex min-w-0 items-start gap-2 rounded-md border bg-sunken py-2 pr-1.5 pl-3 text-xs leading-relaxed",
        pageFrameClass(pathname),
        warn ? "border-soon/40 text-fg-2" : "border-line text-muted",
      )}
    >
      <Icon aria-hidden="true" className={cx("mt-px size-3.5 shrink-0", warn ? "text-soon" : "text-pos")} />
      <span className="min-w-0 flex-1">{notice.text}</span>
      <button
        type="button"
        onClick={() => dismiss(notice.id)}
        aria-label="Tắt thông báo"
        title="Tắt thông báo"
        className="-my-0.5 grid size-6 shrink-0 cursor-pointer place-items-center rounded text-faint transition-colors hover:bg-raised hover:text-fg focus-visible:outline-2 focus-visible:outline-pos"
      >
        <X aria-hidden="true" className="size-3.5" />
      </button>
    </div>
  );
}
