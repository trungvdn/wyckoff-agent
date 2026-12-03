"use client";

// Liên kết danh sách Sự kiện đã nhận diện với biểu đồ: rê chuột (hoặc focus bàn phím) vào một dòng thì biểu đồ tô sáng
// phiên của sự kiện đó; bấm thì ghim tô sáng và cuộn biểu đồ tới phiên đó nếu đang nằm ngoài khung nhìn.
// Mở chi tiết (`detail`): bảng Chi tiết sự kiện thay cột tóm tắt cạnh biểu đồ; mở từ marker trên biểu đồ, dòng thời gian
// hoặc cột Sự kiện, luôn kèm ghim và cuộn biểu đồ tới phiên đó.
// Kèm chế độ Mở rộng biểu đồ (`expanded`): ẩn cột tóm tắt bên phải để biểu đồ dùng hết chiều rộng (> 1080px).
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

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

/** Hàng biểu đồ + cột tóm tắt (> 1080px hai cột, cột phải dính khi cuộn); Mở rộng thì ẩn cột phải, trừ khi đang mở
 *  Chi tiết sự kiện. ≤ 1080px cột tóm tắt nằm dưới biểu đồ và luôn hiện. */
export function ChartWorkspace({ chart, side }: { chart: ReactNode; side: ReactNode }) {
  const ctx = useContext(Ctx);
  const expanded = (ctx?.expanded ?? false) && !ctx?.detail;
  return (
    <div className={expanded ? "grid grid-cols-1 gap-4" : "grid grid-cols-1 gap-4 wide:grid-cols-[minmax(0,1fr)_360px]"}>
      {chart}
      <div className={expanded ? "min-w-0 wide:hidden" : "min-w-0 wide:sticky wide:top-4 wide:self-start"}>{side}</div>
    </div>
  );
}
