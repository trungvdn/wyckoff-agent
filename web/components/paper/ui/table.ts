// Lớp bảng dùng chung cho các tab Đầu tư giả lập (Sổ lệnh, Tài sản, Lịch sử): tiêu đề dính khi cuộn trong khung,
// số canh phải đơn cách, dòng rê chuột sáng nhẹ. Chỉ dùng trong components/paper, không áp cho bảng trang khác.

/** Khung cuộn ngang của bảng (giữ bảng rộng trên điện thoại, không làm tràn trang). */
export const T_WRAP = "relative -mx-1 overflow-x-auto px-1";
export const T_TABLE = "w-full border-collapse text-sm";
export const T_HEAD = "text-left text-xs text-muted";
export const TH = "h-9 border-b border-line pr-3 font-medium whitespace-nowrap last:pr-0";
export const TH_NUM = `${TH} text-right`;
export const TD = "py-2.5 pr-3 align-middle last:pr-0";
export const TD_NUM = `${TD} text-right font-mono tabular-nums whitespace-nowrap`;
export const TD_MUTED = `${TD} text-muted whitespace-nowrap`;
/** Dòng bấm được (mở ngăn chi tiết) */
export const TR = "border-t border-line first:border-t-0 transition-colors";
export const TR_CLICK = `${TR} cursor-pointer hover:bg-raised/60 focus-visible:bg-raised/60 focus-visible:outline-none`;
