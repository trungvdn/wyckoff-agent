import { cx } from "@/components/ui/Card";
import { fmtDate } from "@/lib/format";

const LINK = "inline-flex min-h-6 items-center rounded text-fg-2 max-sm:min-h-10 underline underline-offset-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-macro";
const TERMS = [
  { label: "Điều khoản FRED API", href: "https://fred.stlouisfed.org/docs/api/terms_of_use.html" },
  { label: "Điều khoản Fed New York", href: "https://www.newyorkfed.org/privacy/termsofuse" },
  { label: "Điều khoản BLS", href: "https://www.bls.gov/developers/termsOfService.htm" },
];

/** Nguồn số liệu Mỹ và ba thông báo mà FRED, Fed New York, BLS bắt buộc hiện (docs/macro.md#bản-quyền), cuối cả hai trang
 *  Vĩ mô ở mọi tab. Câu tiếng Anh theo mẫu của từng nơi: không sửa chữ, không rút gọn. `blsAt`: lần lấy số BLS gần nhất. */
export function SourceNotice({ blsAt, className }: { blsAt?: string | null; className?: string }) {
  return (
    <aside aria-label="Thông báo về nguồn số liệu" className={cx("flex flex-col gap-1.5 border-t border-line pt-3 text-xs text-muted", className)}>
      <p className="m-0 tabular-nums">
        Số liệu Mỹ: lợi suất từ Bộ Tài chính Mỹ, lãi suất Fed từ Fed New York, tỷ giá và chỉ số USD từ Fed, CPI và việc làm từ BLS
        {blsAt ? ` (lấy ngày ${fmtDate(blsAt.slice(0, 10))})` : ""}. Giá dầu, PCE lõi, GDP và lịch công bố lấy qua FRED.
        Các cơ quan này không bảo chứng hay chứng nhận sản phẩm.
      </p>
      <div lang="en" className="flex flex-col gap-1">
        <p className="m-0">This product uses the FRED® API but is not endorsed or certified by the Federal Reserve Bank of St. Louis.</p>
        <p className="m-0">
          The Effective Federal Funds Rate (EFFR) is subject to the Terms of Use posted at newyorkfed.org. The New York Fed is not responsible for
          publication of the EFFR by Paper2Pro, does not sanction or endorse any particular republication, and has no liability for your use.
        </p>
        <p className="m-0">BLS.gov cannot vouch for the data or analyses derived from these data after the data have been retrieved from BLS.gov.</p>
      </div>
      <p className="m-0 flex flex-wrap gap-x-4">
        {TERMS.map((t) => <a key={t.href} href={t.href} target="_blank" rel="noreferrer" className={LINK}>{t.label}</a>)}
      </p>
    </aside>
  );
}
