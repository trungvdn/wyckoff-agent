// Màu của từng mã trong cơ cấu tài sản, dùng chung cho biểu đồ tròn (tab Tài sản) và dải tỷ trọng (tab Danh mục) để một mã
// cùng màu ở hai tab. Viết đủ tên lớp để Tailwind sinh tiện ích.
export const SYMBOL_CLS = [
  { stroke: "stroke-alloc-1", bg: "bg-alloc-1" }, { stroke: "stroke-alloc-2", bg: "bg-alloc-2" },
  { stroke: "stroke-alloc-3", bg: "bg-alloc-3" }, { stroke: "stroke-alloc-4", bg: "bg-alloc-4" },
  { stroke: "stroke-alloc-5", bg: "bg-alloc-5" }, { stroke: "stroke-alloc-6", bg: "bg-alloc-6" },
];
export const REST_CLS = { stroke: "stroke-faint", bg: "bg-faint" };
export const CASH_CLS = { stroke: "stroke-alloc-locked", bg: "bg-alloc-locked" };

/** Màu của phần thứ `i` trong `allocation.by_symbol`. */
export const partCls = (key: string, i: number) => (key === "cash" ? CASH_CLS : key === "other" ? REST_CLS : SYMBOL_CLS[i] ?? REST_CLS);
