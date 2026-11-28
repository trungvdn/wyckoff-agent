"use client";

// Pill trạng thái cho trang có nhiều tab giữ sống cùng lúc (keep-alive, như Thị trường): chỉ tab đang hiện mới được đặt
// trạng thái, tab ẩn đã dựng sẵn không được ghi đè. Tách khỏi shell để view và shell không import vòng nhau.
import { createContext, useContext } from "react";
import { SetStatus, type StatusState } from "./StatusContext";

/** Tab đang bọc nội dung có đang hiện không; ngoài shell coi như luôn hiện. */
export const TabActiveContext = createContext(true);

export function TabStatus(props: StatusState) {
  return useContext(TabActiveContext) ? <SetStatus {...props} /> : null;
}
