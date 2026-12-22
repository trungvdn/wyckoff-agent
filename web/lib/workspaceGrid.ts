// Vị trí các phần của trang Phương pháp Wyckoff trong lưới `TripleWorkspace` (components/dashboard/ChartFocus.tsx, ở
// layout `app/co-phieu/layout.tsx`). ≤ 1080px một cột: thanh mã, biểu đồ, Chẩn đoán, Watchlist, các tab. Màn rộng: thanh
// mã trên cả ba cột, Watchlist | biểu đồ | Chẩn đoán, các tab dưới cả ba cột. Watchlist và cột Chẩn đoán tự đặt vị trí
// (`order-3 wide:order-1`, `order-2 wide:order-3`). Module thường (không "use client") để Server Component dùng được.

/** Thanh mã và ghi chú; cả bảng báo lỗi, hạn mức xem phân tích của trang mã. */
export const WS_HEAD = "order-first col-span-full flex min-w-0 flex-col gap-2.5";
/** Thẻ biểu đồ (cột giữa). */
export const WS_CHART = "order-1 flex min-w-0 flex-col gap-3 wide:order-2";
/** Hàng tab dưới lưới: cách lưới 16px, từ 640px là 20px như bố cục trước khi tách layout. */
export const WS_FOOT = "order-last col-span-full min-w-0 mt-1 sm:mt-2 wide:mt-2.5";
