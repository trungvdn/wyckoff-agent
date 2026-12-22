"use client";

// Liên kết danh sách Sự kiện đã nhận diện với biểu đồ: rê chuột (hoặc focus bàn phím) vào một dòng thì biểu đồ tô sáng
// phiên của sự kiện đó; bấm thì ghim tô sáng và cuộn biểu đồ tới phiên đó nếu đang nằm ngoài khung nhìn.
// Mở chi tiết (`detail`): bảng Chi tiết sự kiện thay cột tóm tắt cạnh biểu đồ; mở từ marker trên biểu đồ, dòng thời gian
// hoặc cột Sự kiện, luôn kèm ghim và cuộn biểu đồ tới phiên đó.
// Kèm trạng thái thu gọn hai cột bên (`left`, `right`); Mở rộng biểu đồ (`expanded`) là thu cả hai (> 1080px).
import { PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";

export interface FocusTarget {
  id: string;     // id sự kiện ở danh sách
  kind: string;   // nhãn hiển thị (SC, AR, Spring...)
  date: string;   // ngày của nến, ISO
}

interface ChartFocusValue {
  pinned: FocusTarget | null;
  /** Tăng mỗi lần ghim để biểu đồ cuộn tới, kể cả khi ghim lại cùng sự kiện */
  scrollSeq: number;
  hover: (t: FocusTarget | null) => void;
  togglePin: (t: FocusTarget) => void;
  /** id sự kiện (`WyckoffEvent.id`) đang mở ở bảng Chi tiết sự kiện */
  detail: string | null;
  openDetail: (t: FocusTarget) => void;
  closeDetail: () => void;
  /** Biểu đồ dùng hết chiều rộng: cả Watchlist và cột phải đang thu gọn */
  expanded: boolean;
  setExpanded: (v: boolean) => void;
  /** Watchlist (cột trái): "auto" theo màn hình (mở từ 1360px, thu thành thanh dọc ở 1081–1359px, mở ở màn hẹp) */
  left: PanelState;
  /** Cột phải (Chẩn đoán) */
  right: PanelState;
  toggleLeft: () => void;
  toggleRight: () => void;
}

export type PanelState = "auto" | "open" | "closed";
// Trạng thái thu gọn hai cột bên, nhớ trong trình duyệt (21/12/2026)
const PANELS_KEY = "wyckoff_panels";
const WIDE_MQ = "(min-width: 1081px)";
const LEFT_AUTO_MQ = "(min-width: 1360px)";

/** Cột ở trạng thái "auto" đang mở hay không, theo cỡ màn hình hiện tại. */
function autoOpen(side: "left" | "right"): boolean {
  if (side === "right" || typeof window === "undefined") return true;
  return window.matchMedia(LEFT_AUTO_MQ).matches || !window.matchMedia(WIDE_MQ).matches;
}
const isOpen = (s: PanelState, side: "left" | "right") => (s === "auto" ? autoOpen(side) : s === "open");

const Ctx = createContext<ChartFocusValue | null>(null);
// Sự kiện đang tô sáng để ở context riêng: đổi theo từng lần rê chuột nên chỉ nơi thật sự tô sáng mới vẽ lại, không kéo theo
// thẻ biểu đồ, cột Chẩn đoán và khung lưới (22/12/2026)
const ActiveCtx = createContext<FocusTarget | null>(null);

/** `resetKey` (mã-khung): provider nằm ở layout nên sống qua các lần đổi mã; đổi khóa thì bỏ sự kiện đang tô sáng, ghim
 *  và Chi tiết sự kiện của mã cũ, giữ trạng thái thu gọn hai cột. */
export function ChartFocusProvider({ children, resetKey = "" }: { children: ReactNode; resetKey?: string }) {
  const [hovered, setHovered] = useState<FocusTarget | null>(null);
  const [pinned, setPinned] = useState<FocusTarget | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  const [scrollSeq, setScrollSeq] = useState(0);
  const [prevKey, setPrevKey] = useState(resetKey);
  if (prevKey !== resetKey) {   // đặt lại ngay trong lần vẽ (không qua effect) để mã mới không thấy ghim của mã cũ
    setPrevKey(resetKey);
    setHovered(null);
    setPinned(null);
    setDetail(null);
    setScrollSeq(0);
  }
  const [panels, setPanels] = useState<{ left: PanelState; right: PanelState }>({ left: "auto", right: "auto" });
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PANELS_KEY) ?? "null") as { left?: PanelState; right?: PanelState } | null;
      const ok = (v: unknown): v is PanelState => v === "auto" || v === "open" || v === "closed";
      if (saved) setPanels({ left: ok(saved.left) ? saved.left : "auto", right: ok(saved.right) ? saved.right : "auto" }); // eslint-disable-line react-hooks/set-state-in-effect
    } catch {}
  }, []);
  const savePanels = useCallback((next: (p: { left: PanelState; right: PanelState }) => { left: PanelState; right: PanelState }) => {
    setPanels((p) => {
      const v = next(p);
      try { localStorage.setItem(PANELS_KEY, JSON.stringify(v)); } catch {}
      return v;
    });
  }, []);
  const toggleLeft = useCallback(() => savePanels((p) => ({ ...p, left: isOpen(p.left, "left") ? "closed" : "open" })), [savePanels]);
  const toggleRight = useCallback(() => savePanels((p) => ({ ...p, right: isOpen(p.right, "right") ? "closed" : "open" })), [savePanels]);
  const expanded = panels.left === "closed" && panels.right === "closed";
  const setExpanded = useCallback((v: boolean) => savePanels(() => (v ? { left: "closed", right: "closed" } : { left: "open", right: "open" })), [savePanels]);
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
    () => ({
      pinned, scrollSeq, hover: setHovered, togglePin, detail, openDetail, closeDetail, expanded, setExpanded,
      left: panels.left, right: panels.right, toggleLeft, toggleRight,
    }),
    [pinned, scrollSeq, togglePin, detail, openDetail, closeDetail, expanded, setExpanded, panels, toggleLeft, toggleRight],
  );
  return <Ctx.Provider value={value}><ActiveCtx.Provider value={hovered ?? pinned}>{children}</ActiveCtx.Provider></Ctx.Provider>;
}

/** Ngoài provider (biểu đồ dùng ở nơi khác) thì không có tô sáng. */
export function useChartFocus(): ChartFocusValue | null {
  return useContext(Ctx);
}

/** Sự kiện đang tô sáng: đang rê chuột, không thì sự kiện đã ghim. Dùng ở lá thấp nhất có thể vì đổi liên tục khi rê. */
export function useChartActive(): FocusTarget | null {
  return useContext(ActiveCtx);
}

/** Wyckoff Workspace: Watchlist | biểu đồ | Chẩn đoán (21/12/2026, kiểu trading terminal, chart-first).
 *  Màn rộng (> 1080px) ba cột; Watchlist và cột phải thu gọn độc lập thành thanh dọc 40px (nút ở đầu mỗi cột, nhớ trong
 *  trình duyệt). Watchlist mặc định mở từ 1360px, 1081–1359px mặc định là thanh dọc để biểu đồ đủ rộng. Mở rộng biểu đồ là
 *  thu cả hai cột; đang mở Chi tiết sự kiện thì cột phải luôn hiện. ≤ 1080px một cột: biểu đồ trước, rồi Chẩn đoán,
 *  Watchlist; cột thu gọn thành một hàng bấm để mở. Hai cột bên cao bằng thẻ biểu đồ, cuộn bên trong, trôi cùng biểu đồ khi cuộn
 *  trang: không đặt `sticky`, vì phạm vi dính là cả lưới gồm hàng tab nên hai cột sẽ đè lên các tab (22/12/2026). */
// Độ rộng cột phải (Chẩn đoán) do người dùng kéo thanh chia giữa biểu đồ và cột phải; nhớ trong trình duyệt
const SIDE_KEY = "wyckoff_side_width";
// Chiều cao vùng vẽ biểu đồ ở màn rộng: đo vị trí khung biểu đồ để cả thẻ biểu đồ (gồm Nhật ký sự kiện ở chân thẻ) nằm
// trong màn hình khi mở trang (không cần cuộn), trong khoảng CHART_MIN–CHART_MAX. Chưa đo xong thì dùng CHART_H theo cửa sổ.
// Hai cột bên cao bằng thẻ biểu đồ: --chart-h cộng phần đầu, chân thẻ (--chart-chrome, đo cùng lúc).
const CHART_H = "clamp(320px, calc(100dvh - 330px), 760px)";
const CHART_MIN = 320;
const CHART_MAX = 760;
const BOTTOM_GAP = 16; // khoảng trống dưới thẻ biểu đồ tới mép màn hình
const SIDE_DEFAULT = 340;
const SIDE_MIN = 280;
const SIDE_MAX = 560;
const clampSide = (w: number) => Math.round(Math.min(SIDE_MAX, Math.max(SIDE_MIN, w)));
const LEFT_W = "clamp(232px,15vw,288px)";
const RAIL_W = "40px";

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
      className="group absolute top-0 -left-2.5 z-20 hidden h-full w-2.5 cursor-col-resize touch-none justify-center outline-none wide:flex"
    >
      <span aria-hidden="true" className="my-2 w-0.5 rounded-full bg-transparent transition-colors group-hover:bg-line-strong group-focus-visible:bg-pos group-active:bg-pos" />
    </div>
  );
}

/** Cột đã thu gọn: màn rộng là thanh dọc 40px cao bằng thẻ biểu đồ (biểu tượng, tên dọc); màn hẹp là một hàng bấm để mở. */
function Rail({ side, label, onOpen, className }: { side: "left" | "right"; label: string; onOpen: () => void; className?: string }) {
  const Icon = side === "left" ? PanelLeftOpen : PanelRightOpen;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-expanded={false}
      aria-label={`Mở ${label}`}
      title={`Mở ${label}`}
      className={cx(
        "flex h-11 w-full cursor-pointer items-center gap-2 rounded-[10px] border border-line bg-surface px-3 text-[13px] font-semibold text-fg-2 transition-colors hover:border-line-strong hover:text-fg",
        "wide:h-[calc(var(--chart-h)_+_var(--chart-chrome))] wide:w-10 wide:flex-col wide:justify-start wide:gap-3 wide:px-0 wide:py-3",
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-4 flex-none" strokeWidth={2} />
      <span className="wide:[writing-mode:vertical-rl]">{label}</span>
      <span className="ml-auto text-xs font-medium text-muted wide:hidden">Mở</span>
    </button>
  );
}

/** Nút thu gọn đặt ở đầu Watchlist / cột phải. */
export function CollapseButton({ side, label }: { side: "left" | "right"; label: string }) {
  const ctx = useContext(Ctx);
  if (!ctx) return null;
  const Icon = side === "left" ? PanelLeftClose : PanelRightClose;
  return (
    <button
      type="button"
      onClick={side === "left" ? ctx.toggleLeft : ctx.toggleRight}
      aria-expanded={true}
      aria-label={`Thu gọn ${label}`}
      title={`Thu gọn ${label}`}
      className="grid size-10 flex-none cursor-pointer place-items-center rounded-md text-muted transition-colors hover:bg-raised hover:text-fg wide:size-7"
    >
      <Icon aria-hidden="true" className="size-4" strokeWidth={2} />
    </button>
  );
}

const SideCtx = createContext<{ width: number; resize: (w: number) => void; closed: boolean } | null>(null);

/** Cột phải (Chẩn đoán): thanh chia đổi độ rộng, thu gọn thành thanh dọc; độ rộng do `TripleWorkspace` giữ qua các mã. */
export function WorkspaceSide({ children }: { children: ReactNode }) {
  const ctx = useContext(Ctx);
  const side = useContext(SideCtx);
  return (
    <div className="relative order-2 min-w-0 wide:order-3 wide:self-start">
      {side?.closed ? (
        <Rail side="right" label="Chẩn đoán Wyckoff" onOpen={() => ctx?.toggleRight()} />
      ) : (
        <>
          {side && <SideResizer width={side.width} onChange={side.resize} />}
          <div className="no-scrollbar wide:max-h-[calc(var(--chart-h)_+_var(--chart-chrome))] wide:overflow-y-auto wide:overscroll-contain">{children}</div>
        </>
      )}
    </div>
  );
}

/** Khung lưới ở `app/co-phieu/layout.tsx` (WorkspaceLayout): `left` (Watchlist) sống qua các lần đổi mã; `children` là
 *  các phần của trang mã (thanh mã `WS_HEAD`, biểu đồ `WS_CHART`, `WorkspaceSide`, các tab `WS_FOOT`) hoặc khung chờ.
 *  `measureKey` đổi khi biểu đồ mới thay khung chờ: đo lại chiều cao biểu đồ dù lưới không đổi kích thước. */
export function TripleWorkspace({ left, children, measureKey }: { left: ReactNode; children: ReactNode; measureKey?: string }) {
  const ctx = useContext(Ctx);
  const leftState = ctx?.left ?? "auto";
  const rightClosed = ctx?.right === "closed" && !ctx?.detail;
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
    const wide = window.matchMedia(WIDE_MQ);
    const measure = () => {
      const box = el.querySelector<HTMLElement>("[data-chart-box]");
      const card = box?.closest("section");
      if (!wide.matches) { setFit(null); return; }
      if (!box || !card) return;   // khung chờ lúc đổi mã: giữ chiều cao đã đo, không nhảy bố cục
      const b = box.getBoundingClientRect();
      const c = card.getBoundingClientRect();
      const below = c.bottom - b.bottom + BOTTOM_GAP;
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
  }, [measureKey]);
  const changeSide = (w: number) => {
    setSideW(w);
    try { localStorage.setItem(SIDE_KEY, String(w)); } catch {}
  };
  const open = () => ctx?.toggleLeft();
  // Cột trái: "auto" để CSS chọn theo màn hình (không nhảy bố cục lúc tải), còn lại theo lựa chọn của người dùng
  const vars: Record<string, string> = {
    "--side-w": `${sideW}px`,
    "--r-col": rightClosed ? RAIL_W : `${sideW}px`,
    "--chart-h": fit ? `${fit.h}px` : CHART_H,
    "--chart-chrome": `${fit?.chrome ?? 150}px`,
  };
  if (leftState !== "auto") vars["--l-col"] = leftState === "open" ? LEFT_W : RAIL_W;
  return (
    <div
      ref={root}
      style={vars as CSSProperties}
      className={cx(
        "grid grid-cols-1 gap-3 wide:grid-cols-[var(--l-col)_minmax(0,1fr)_var(--r-col)] wide:gap-2.5",
        // Giá trị viết thẳng để Tailwind quét được; trùng RAIL_W, LEFT_W
        leftState === "auto" && "[--l-col:40px] min-[1360px]:[--l-col:clamp(232px,15vw,288px)]",
      )}
    >
      <div className="order-3 min-w-0 wide:order-1 wide:self-start">
        {leftState === "auto" ? (
          <>
            <div className="wide:max-[1359px]:hidden">{left}</div>
            <Rail side="left" label="Watchlist" onOpen={open} className="hidden wide:max-[1359px]:flex" />
          </>
        ) : leftState === "open" ? left : <Rail side="left" label="Watchlist" onOpen={open} />}
      </div>
      <SideCtx.Provider value={{ width: sideW, resize: changeSide, closed: rightClosed }}>{children}</SideCtx.Provider>
    </div>
  );
}
