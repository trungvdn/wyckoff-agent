import { cx } from "@/components/ui/Card";

const TERMS = "https://fred.stlouisfed.org/docs/api/terms_of_use.html";

/** Thông báo bắt buộc của FRED API (docs/macro.md#bản-quyền), cuối cả hai trang Vĩ mô ở mọi tab. Câu tiếng Anh theo mẫu của
 *  FRED: không sửa chữ, không rút gọn. */
export function FredNotice({ className }: { className?: string }) {
  return (
    <aside aria-label="Thông báo về nguồn FRED" className={cx("flex flex-col gap-1 border-t border-line pt-3 text-xs text-muted", className)}>
      <p lang="en" className="m-0">This product uses the FRED® API but is not endorsed or certified by the Federal Reserve Bank of St. Louis.</p>
      <p className="m-0">
        Số liệu Mỹ, giá dầu và tỷ giá quốc tế lấy qua FRED. Ngân hàng Dự trữ Liên bang St. Louis không bảo chứng hay chứng nhận sản phẩm này.{" "}
        <a href={TERMS} target="_blank" rel="noreferrer" className="rounded text-fg-2 underline underline-offset-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-macro">Điều khoản FRED API</a>
      </p>
    </aside>
  );
}
