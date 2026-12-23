// Màn rộng (breakpoint `wide` của globals.css, trên 1080px) cho chỗ phải đổi cấu trúc chứ không chỉ đổi lớp CSS. Server coi
// như màn rộng.
import { useSyncExternalStore } from "react";

const WIDE = "(min-width: 1081px)";
function subscribe(fn: () => void) {
  const mq = window.matchMedia(WIDE);
  mq.addEventListener("change", fn);
  return () => mq.removeEventListener("change", fn);
}
export const useWide = () => useSyncExternalStore(subscribe, () => window.matchMedia(WIDE).matches, () => true);
