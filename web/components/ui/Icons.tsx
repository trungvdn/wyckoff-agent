// Icon nét mảnh dùng chung cho nút trên hàng tiêu đề trang (kiểu thanh lệnh: icon đứng trước chữ, cùng cỡ 17px).

const BASE = {
  width: 17,
  height: 17,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

/** Dấu cộng: thêm mới */
export function PlusIcon({ className }: { className?: string }) {
  return (
    <svg {...BASE} strokeWidth={2.6} className={className}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

/** Mũi tên xuống khay: tải file về máy */
export function DownloadIcon({ className }: { className?: string }) {
  return (
    <svg {...BASE} className={className}>
      <path d="M12 4v11" />
      <path d="M7 10l5 5 5-5" />
      <path d="M5 20h14" />
    </svg>
  );
}
