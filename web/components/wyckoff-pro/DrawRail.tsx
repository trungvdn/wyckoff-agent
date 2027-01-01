"use client";

// Thanh công cụ vẽ bên trái biểu đồ (mockup Wyckoff Pro V4): con trỏ, đường ngang, đường xu hướng, thước đo, khung Trading Range, chữ, ghi chú; độ đậm vùng giá, vùng xác nhận và
// bác bỏ; hoàn tác; thu gọn. Nút nào bật cũng có `aria-pressed`, tên nằm ở `aria-label` và tooltip.
import type { ReactNode } from "react";
import type { DrawKind } from "@/lib/drawings";
import { ProIcon, type ProIconName } from "./ProIcon";
import css from "./Pro.module.css";

export type Tool = "cross" | "note" | DrawKind;
const TOOLS: { id: Tool; label: string }[] = [
  { id: "cross", label: "Con trỏ" }, { id: "hline", label: "Kẻ đường ngang" }, { id: "slope", label: "Vẽ đường xu hướng" }, { id: "ruler", label: "Đo biến động" },
  { id: "range", label: "Vẽ Trading Range" }, { id: "text", label: "Viết chữ" }, { id: "note", label: "Ghi chú vào nến" },
];
export const toolLabel = (t: Tool) => TOOLS.find((x) => x.id === t)!.label;

export function DrawRail({ id, tool, onTool, shadeOpen, onShade, zones, onZones, canUndo, onUndo, onFold }: {
  id: string; tool: Tool; onTool: (t: Tool) => void; shadeOpen: boolean; onShade: () => void; zones: boolean; onZones: () => void;
  canUndo: boolean; onUndo: () => void; onFold: () => void;
}) {
  const button = (icon: ProIconName, label: string, onClick: () => void, extra: { pressed?: boolean; expanded?: boolean; disabled?: boolean } = {}): ReactNode => (
    <button key={icon} type="button" aria-label={label} title={label} aria-pressed={extra.pressed} aria-expanded={extra.expanded} disabled={extra.disabled} onClick={onClick}>
      <ProIcon name={icon} size={18} />
    </button>
  );
  return (
    <div id={id} role="group" aria-label="Công cụ vẽ" className={css.rail}>
      {TOOLS.map((t) => button(t.id, t.label, () => onTool(t.id), { pressed: tool === t.id }))}
      <hr />
      {button("shade", "Độ đậm vùng giá", onShade, { expanded: shadeOpen })}
      {button("zones", "Vùng xác nhận và bác bỏ", onZones, { pressed: zones })}
      {button("undo", "Hoàn tác nét vẽ", onUndo, { disabled: !canUndo })}
      <hr />
      {button("fold", "Thu gọn thanh vẽ", onFold)}
    </div>
  );
}
