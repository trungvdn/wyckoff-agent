"use client";

// Hộp thoại ít dùng của Đầu tư giả lập (sửa lệnh, thêm quy tắc bán) tải bằng gói JS riêng: không nằm trong lần tải đầu của
// trang Đặt lệnh. `preloadPaperDialogs` gọi lúc trang rảnh nên bấm nút là mở ngay.
import dynamic from "next/dynamic";

const loadModify = () => import("./ModifyOrder").then((m) => m.ModifyOrderDialog);
const loadRule = () => import("./PaperRuleDialog").then((m) => m.PaperRuleDialog);

export const ModifyOrderDialog = dynamic(loadModify, { ssr: false });
export const PaperRuleDialog = dynamic(loadRule, { ssr: false });

export function preloadPaperDialogs(): Promise<unknown> {
  return Promise.all([loadModify(), loadRule()]);
}
