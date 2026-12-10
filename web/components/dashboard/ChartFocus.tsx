"use client";

// Liên kết danh sách Sự kiện đã nhận diện với biểu đồ: rê chuột (hoặc focus bàn phím) vào một dòng thì biểu đồ tô sáng
// phiên của sự kiện đó; bấm thì ghim tô sáng và cuộn biểu đồ tới phiên đó nếu đang nằm ngoài khung nhìn.
// Mở chi tiết (`detail`): bảng Chi tiết sự kiện thay cột tóm tắt cạnh biểu đồ; mở từ marker trên biểu đồ, dòng thời gian
// hoặc cột Sự kiện, luôn kèm ghim và cuộn biểu đồ tới phiên đó.
// Kèm chế độ Mở rộng biểu đồ (`expanded`): ẩn Watchlist và cột Chẩn đoán để biểu đồ dùng hết chiều rộng (> 1080px).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";

export interface FocusTarget {
  id: string;     // id sự kiện ở danh sách
  kind: string;   // nhãn hiển thị (SC, AR, Spring...)
  date: string;   // ngày của nến, ISO
}

interface ChartFocusValue {
  /** Sự kiện đang tô sáng: đang rê chuột, không thì sự kiện đã ghim */
  active: FocusTarget | null;
  pinned: FocusTarget | null;
  /** Tăng mỗi lần ghim để biểu đồ cuộn tới, kể cả khi ghim lại cùng sự kiện */
  scrollSeq: number;
  hover: (t: FocusTarget | null) => void;
  togglePin: (t: FocusTarget) => void;
  /** id sự kiện (`WyckoffEvent.id`) đang mở ở bảng Chi tiết sự kiện */
  detail: string | null;
  openDetail: (t: FocusTarget) => void;
  closeDetail: () => void;
  /** Ẩn cột tóm tắt bên phải, biểu đồ dùng hết chiều rộng */
  expanded: boolean;
  setExpanded: (v: boolean) => void;
}

const Ctx = createContext<ChartFocusValue | null>(null);

export function ChartFocusProvider({ children }: { children: ReactNode }) {
  const [hovered, setHovered] = useState<FocusTarget | null>(null);
  const [pinned, setPinned] = useState<FocusTarget | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  const [scrollSeq, setScrollSeq] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const togglePin = useCallback((t: FocusTarget) => {
    setPinned((p) => (p?.id === t.id ? null : t));
    setScrollSeq((n) => n + 1);
  }, []);
  const openDetail = useCallback((t: FocusTarget) => {
    setPinned(t);
    setDetail(t.id);
    setScrollSeq((n) => n + 1);
  }, []);
  const closeDetail = useCallback(() => {
    setDetail(null);
    setPinned(null);
  }, []);
  const value = useMemo(
    () => ({ active: hovered ?? pinned, pinned, scrollSeq, hover: setHovered, togglePin, detail, openDetail, closeDetail, expanded, setExpanded }),
    [hovered, pinned, scrollSeq, togglePin, detail, openDetail, closeDetail, expanded],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Ngoài provider (biểu đồ dùng ở nơi khác) thì không có tô sáng. */
export function useChartFocus(): ChartFocusValue | null {
  return useContext(Ctx);
}

/** Wyckoff Workspace (10/12/2026): Watchlist | biểu đồ | Chẩn đoán. Từ 1360px ba cột; 1081–1359px biểu đồ và Chẩn đoán,
 *  Watchlist xuống dưới chiếm hết hàng; ≤ 1080px một cột (biểu đồ, Chẩn đoán, Watchlist). Mở rộng biểu đồ thì ẩn hai cột
 *  bên, trừ khi đang mở Chi tiết sự kiện (cột phải vẫn hiện). Cột Chẩn đoán dính khi cuộn. */
// Độ rộng cột phải (Chẩn đoán) do người dùng kéo thanh chia giữa biểu đồ và cột phải; nhớ trong trình duyệt
const SIDE_KEY = "wyckoff_side_width";
// Chiều cao vùng vẽ biểu đồ ở màn rộng: đo vị trí khung biểu đồ và Nhật ký sự kiện để cả hai nằm trong màn hình khi mở trang
// (không cần cuộn), trong khoảng CHART_MIN–CHART_MAX. Chưa đo xong (lần vẽ đầu, skeleton) thì dùng CHART_H theo cửa sổ.
// Watchlist cao bằng thẻ biểu đồ: --chart-h cộng phần đầu, chân thẻ (--chart-chrome, đo cùng lúc).
const CHART_H = "clamp(300px, calc(100dvh - 480px), 620px)";
const CHART_MIN = 300;
const CHART_MAX = 620;
const BOTTOM_GAP = 16; // khoảng trống dưới Nhật ký sự kiện tới mép màn hình
const SIDE_DEFAULT = 360;
const SIDE_MIN = 300;
const SIDE_MAX = 560;
const clampSide = (w: number) => Math.round(Math.min(SIDE_MAX, Math.max(SIDE_MIN, w)));

/** Thanh chia dọc ở mép trái cột phải: kéo chuột (hoặc phím mũi tên trái phải) để đổi độ rộng, bấm đúp để về mặc định. */
function SideResizer({ width, onChange }: { width: number; onChange: (w: number) => void }) {
  const drag = useRef<{ x: number; w: number } | null>(null);
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Đổi độ rộng cột bên phải"
      aria-valuemin={SIDE_MIN}
      aria-valuemax={SIDE_MAX}
      aria-valuenow={width}
      tabIndex={0}
      title="Kéo để đổi độ rộng, bấm đúp để về mặc định"
      onPointerDown={(e) => {
        drag.current = { x: e.clientX, w: width };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (drag.current) onChange(clampSide(drag.current.w - (e.clientX - drag.current.x)));
      }}
      onPointerUp={() => { drag.current = null; }}
      onPointerCancel={() => { drag.current = null; }}
      onDoubleClick={() => onChange(SIDE_DEFAULT)}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") { e.preventDefault(); onChange(clampSide(width + 16)); }
        if (e.key === "ArrowRight") { e.preventDefault(); onChange(clampSide(width - 16)); }
      }}
      className="group absolute top-0 -left-3 z-20 hidden h-full w-3 cursor-col-resize touch-none justify-center outline-none wide:flex"
    >
      <span aria-hidden="true" className="my-2 w-0.5 rounded-full bg-transparent transition-colors group-hover:bg-line-strong group-focus-visible:bg-pos group-active:bg-pos" />
    </div>
  );
}

export function TripleWorkspace({ left, chart, side }: { left: ReactNode; chart: ReactNode; side: ReactNode }) {
  const ctx = useContext(Ctx);
  const expanded = ctx?.expanded ?? false;
  const sideShown = !expanded || !!ctx?.detail;
  const [sideW, setSideW] = useState(SIDE_DEFAULT);
  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(SIDE_KEY));
      if (saved) setSideW(clampSide(saved)); // eslint-disable-line react-hooks/set-state-in-effect
    } catch {}
  }, []);
  const root = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<{ h: number; chrome: number } | null>(null);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const wide = window.matchMedia("(min-width: 1081px)");
    const measure = () => {
      const box = el.querySelector<HTMLElement>("[data-chart-box]");
      const card = box?.closest("section");
      if (!wide.matches || !box || !card) { setFit(null); return; }
      const b = box.getBoundingClientRect();
      const c = card.getBoundingClientRect();
      const log = el.querySelector<HTMLElement>("[data-event-log]");
      const below = c.bottom - b.bottom + (log ? log.getBoundingClientRect().height + 12 : 0) + BOTTOM_GAP;
      const h = Math.round(Math.min(CHART_MAX, Math.max(CHART_MIN, window.innerHeight - (b.top + window.scrollY) - below)));
      const chrome = Math.round(c.height - b.height);
      setFit((f) => (f && f.h === h && f.chrome === chrome ? f : { h, chrome }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    wide.addEventListener("change", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
      wide.removeEventListener("change", measure);
    };
  }, [expanded]);
  const changeSide = (w: number) => {
    setSideW(w);
    try { localStorage.setItem(SIDE_KEY, String(w)); } catch {}
  };
  return (
    <div
      ref={root}
      style={{ "--side-w": `${sideW}px`, "--chart-h": fit ? `${fit.h}px` : CHART_H, "--chart-chrome": `${fit?.chrome ?? 126}px` } as CSSProperties}
      className={
        expanded
          ? sideShown ? "grid grid-cols-1 gap-3 wide:grid-cols-[minmax(0,1fr)_var(--side-w)]" : "grid grid-cols-1 gap-3"
          : "grid grid-cols-1 gap-3 wide:grid-cols-[minmax(0,1fr)_var(--side-w)] min-[1360px]:grid-cols-[clamp(264px,17vw,320px)_minmax(0,1fr)_var(--side-w)]"
      }
    >
      <div className={expanded ? "hidden" : "order-3 min-w-0 wide:col-span-2 min-[1360px]:order-none min-[1360px]:col-span-1 min-[1360px]:sticky min-[1360px]:top-4 min-[1360px]:self-start"}>{left}</div>
      <div className="flex min-w-0 flex-col gap-3">{chart}</div>
      <div className={sideShown ? "relative min-w-0 wide:sticky wide:top-4 wide:self-start" : "min-w-0 wide:hidden"}>
        {sideShown && <SideResizer width={sideW} onChange={changeSide} />}
        {side}
      </div>
    </div>
  );
}
