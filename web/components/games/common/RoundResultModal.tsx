"use client";

// Popup kết quả sau mỗi lượt dùng chung cho các trò chơi (#103), theo mẫu bảng chấm của Bản Lĩnh Vào Lệnh: nền mờ che bàn
// chơi, thẻ game-card-hi viền màu chủ đề của trò, dải trạng thái (đúng / chưa đúng / hết giờ) kèm điểm hay Hạt Mầm ở đầu,
// thân cuộn được, chân hộp cố định có nút sang lượt sau. Thay cho thẻ kết quả hiện tại chỗ chiếm diện tích bàn chơi.
//
// - Focus vào nút đi tiếp khi mở (không kéo trang), Tab quay vòng trong hộp; Enter bấm nút đang focus.
// - "Xem lại" (hoặc Esc) thu hộp thành thanh nổi ở đáy màn hình để nhìn bàn chơi (biểu đồ lộ phiên tiếp theo, hồ sơ, cân...);
//   thanh có nút mở lại và nút đi tiếp. Khi hộp đang mở thì khóa cuộn trang phía sau.
// - `delayMs`: mở trễ để hiệu ứng trên bàn chơi (biểu đồ chớp, % bay lên) kịp hiện trước khi bị nền mờ che.
// - Chuyển động qua framer-motion, trò chơi bọc MotionConfig reducedMotion="user" nên giảm chuyển động thì hiện thẳng.
import { motion } from "framer-motion";
import { ArrowRight, Eye, Maximize2 } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";

export type ResultTone = "pos" | "neg" | "warn";

const TONE: Record<ResultTone, { bar: string; dot: string; glow: string }> = {
  pos: { bar: "border-pos/40 bg-pos-soft", dot: "bg-pos text-on-pos", glow: "bg-pos/15" },
  neg: { bar: "border-neg/40 bg-neg-soft", dot: "bg-neg text-on-neg", glow: "bg-neg/10" },
  warn: { bar: "border-notice-warn/40 bg-notice-warn/10", dot: "bg-notice-warn text-bg", glow: "bg-notice-warn/10" },
};

const WIDTH = { md: "max-w-[640px]", lg: "max-w-[760px]", xl: "max-w-[960px]" } as const;

export function RoundResultModal({
  tone, icon, title, aside, eyebrow, ringClass, nextLabel, onNext, peekLabel = "Xem lại bàn chơi", footer, width = "lg", delayMs = 0, children,
}: {
  tone: ResultTone;
  /** Icon trong chấm tròn của dải trạng thái (Check, X, Clock3...) */
  icon: ReactNode;
  /** Kết luận của lượt, cũng là tên hộp thoại cho trình đọc màn hình */
  title: ReactNode;
  /** Điểm, Hạt Mầm, Combo bên phải dải trạng thái */
  aside?: ReactNode;
  /** Dòng nhỏ phía trên kết luận: "Câu 2/5", "Quý 3"... */
  eyebrow?: ReactNode;
  /** Viền màu chủ đề của trò: "ring-game-signal/40" */
  ringClass?: string;
  nextLabel: string;
  onNext: () => void;
  /** Nhãn nút thu nhỏ để xem bàn chơi phía sau: "Xem biểu đồ", "Xem hồ sơ"... */
  peekLabel?: string;
  /** Nội dung thêm ở chân hộp, bên trái nút đi tiếp */
  footer?: ReactNode;
  width?: keyof typeof WIDTH;
  delayMs?: number;
  children: ReactNode;
}) {
  const [ready, setReady] = useState(delayMs <= 0);
  // Mở trễ; trong lúc chờ coi như đang thu nhỏ (không khóa cuộn, không bắt phím)
  const [peek, setPeek] = useState(delayMs > 0);
  useEffect(() => {
    if (delayMs <= 0) return;
    const id = window.setTimeout(() => {
      setReady(true);
      setPeek(false);
    }, delayMs);
    return () => window.clearTimeout(id);
  }, [delayMs]);
  const titleId = useId();
  const box = useRef<HTMLDivElement>(null);
  const nextBtn = useRef<HTMLButtonElement>(null);
  const peekNext = useRef<HTMLButtonElement>(null);
  // Thu nhỏ: focus nút đi tiếp của thanh nổi để Enter vẫn đi tiếp như khi hộp mở
  useEffect(() => {
    if (ready && peek) peekNext.current?.focus({ preventScroll: true });
  }, [ready, peek]);
  const t = TONE[tone];

  // Trả focus về điều khiển trước khi hộp mở (nếu nó còn trên trang và không bị khóa) khi hộp gỡ đi
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    return () => {
      if (before && before !== document.body && before.isConnected && !before.matches(":disabled")) before.focus({ preventScroll: true });
    };
  }, []);

  // Đang thu nhỏ: chừa đáy trang bằng chiều cao thanh nổi để thanh không che dòng cuối của bàn chơi
  useEffect(() => {
    if (!ready || !peek) return;
    const body = document.body;
    const prev = body.style.paddingBottom;
    body.style.paddingBottom = "7rem";
    return () => {
      body.style.paddingBottom = prev;
    };
  }, [ready, peek]);

  // Mở (hoặc mở lại sau khi xem bàn chơi): focus nút đi tiếp, không cuộn trang; khóa cuộn trang phía sau
  useEffect(() => {
    if (peek) return;
    nextBtn.current?.focus({ preventScroll: true });
    const body = document.body;
    const prev = body.style.overflow;
    body.style.overflow = "hidden";
    return () => {
      body.style.overflow = prev;
    };
  }, [peek]);

  // Esc thu nhỏ; Tab quay vòng trong hộp
  useEffect(() => {
    if (peek) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setPeek(true);
        return;
      }
      if (e.key !== "Tab" || !box.current) return;
      const items = box.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])');
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      } else if (!box.current.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [peek]);

  const nextButton = (ref?: React.Ref<HTMLButtonElement>) => (
    <button ref={ref} type="button" onClick={onNext}
      className="inline-flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-lg bg-pos px-5 whitespace-nowrap text-sm font-black text-on-pos shadow-[0_3px_0_var(--color-pos-dim)] hover:bg-pos-hover active:translate-y-0.5 active:shadow-[0_1px_0_var(--color-pos-dim)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos">
      {nextLabel} <ArrowRight className="size-4" aria-hidden />
    </button>
  );

  if (!ready) return null;
  if (peek) {
    // Thanh nổi ở đáy: kết luận rút gọn, mở lại, đi tiếp; chừa lề phải cho nút Hỗ trợ nổi
    return (
      <motion.div role="region" aria-label="Kết quả lượt vừa chơi (đã thu nhỏ)"
        initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.2 }}
        className="fixed inset-x-0 bottom-0 z-50 pr-20 pb-3 pl-3 sm:pr-24">
        {/* Điện thoại: hàng trên kết luận, hàng dưới hai nút chia đôi; từ sm một hàng */}
        <div className={cx("game-card-hi mx-auto flex max-w-[760px] flex-col gap-2 rounded-2xl p-2.5 shadow-2xl ring-1 sm:flex-row sm:items-center sm:gap-3", ringClass)}>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className={cx("grid size-8 shrink-0 place-items-center rounded-full", t.dot)}>{icon}</span>
            <p className="m-0 min-w-0 flex-1 truncate text-sm font-bold text-fg">{title}</p>
          </div>
          <div className="flex gap-2 *:flex-1 *:justify-center sm:*:flex-none">
            <button type="button" onClick={() => setPeek(false)} aria-label="Mở lại kết quả"
              className="inline-flex h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-line-strong px-3 text-sm font-semibold whitespace-nowrap text-fg hover:bg-raised">
              <Maximize2 className="size-4" aria-hidden /> Mở lại
            </button>
            {nextButton(peekNext)}
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-bg/75 p-2 backdrop-blur-sm sm:items-center sm:p-6"
      onMouseDown={(e) => { if (e.target === e.currentTarget) setPeek(true); }}>
      <motion.div ref={box} role="dialog" aria-modal="true" aria-labelledby={titleId}
        initial={{ opacity: 0, y: 24, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.26, ease: "easeOut" }}
        className={cx("game-card-hi relative flex max-h-[calc(100dvh-1rem)] w-full flex-col overflow-hidden rounded-2xl ring-1 sm:max-h-[calc(100dvh-3rem)]", WIDTH[width], ringClass)}>
        <div aria-hidden className={cx("pointer-events-none absolute -top-24 left-1/2 size-64 -translate-x-1/2 rounded-full blur-3xl", t.glow)} />

        <header role="status" className={cx("relative flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-3 sm:px-5", t.bar)}>
          <motion.span initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 380, damping: 18 }}
            className={cx("grid size-9 shrink-0 place-items-center rounded-full", t.dot)}>{icon}</motion.span>
          <div className="flex min-w-[min(100%,14rem)] flex-1 flex-col">
            {eyebrow && <span className="text-[11px] font-semibold tracking-widest text-muted uppercase tabular-nums">{eyebrow}</span>}
            <h2 id={titleId} className="m-0 text-[15px] leading-snug font-bold text-fg sm:text-base">{title}</h2>
          </div>
          {aside && <div className="shrink-0">{aside}</div>}
        </header>

        <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">{children}</div>

        <footer className="relative flex shrink-0 flex-wrap items-center gap-2 border-t border-line bg-surface/60 px-4 py-3 sm:px-5">
          <button type="button" onClick={() => setPeek(true)}
            className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-fg-2 hover:bg-raised hover:text-fg">
            <Eye className="size-4" aria-hidden /> {peekLabel}
          </button>
          {footer}
          <span className="ml-auto hidden text-xs text-muted sm:inline">Nhấn <kbd className="font-mono">Enter</kbd></span>
          {nextButton(nextBtn)}
        </footer>
      </motion.div>
    </div>
  );
}
