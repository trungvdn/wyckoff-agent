"use client";

// Khung chuyển tiếp dưới bằng Cấp 3 (#104, docs/certificates.md#bước-chuyển-tiếp): lời chúc mừng, checklist 4 bước chuẩn bị
// trước khi dùng tiền thật và miễn trừ. Không khuyến nghị mua bán; nút Chuyển sang tài khoản thật chỉ hiện khi máy chủ mở
// link giới thiệu (WYCKOFF_REFERRAL_OPEN, #96).
import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import { cx } from "@/components/ui/Card";
import { CertificateRealAccount } from "@/components/referral/RealAccountEntry";
import { Sprout } from "./parts";

const STEPS = [
  { title: "Nguyên tắc: chỉ dùng tiền nhàn rỗi", body: "Tiền sinh hoạt, quỹ khẩn cấp hay tiền vay không nên dùng tiền sinh hoạt, quỹ khẩn cấp hay tiền vay. Số tiền đầu tư có thể nằm im hoặc giảm giá trị nhiều tháng." },
  { title: "Chia nhỏ vốn từng phần", body: "Giải ngân theo nhiều đợt và không dồn toàn bộ vào một mã, giống cách bạn đã tập ở tài khoản Tập luyện." },
  { title: "Có sẵn mức giá sẽ bán khi sai", body: "Nhà đầu tư kỷ luật ghi sẵn điểm cắt lỗ trước khi đặt lệnh mua, như quy tắc Chốt lỗ ở Đầu tư giả lập." },
  { title: "CTCK uy tín thuộc VSDC", body: "Công ty chứng khoán được Ủy ban Chứng khoán Nhà nước cấp phép và là thành viên lưu ký của VSDC giúp tài sản được lưu ký tách bạch." },
];

export function RealMoneyBridge() {
  const [open, setOpen] = useState(false);
  const panel = useId();
  return (
    <section aria-labelledby={`${panel}-h`} className="flex flex-col gap-4">
      <div className="flex flex-col gap-3.5 rounded-2xl border border-cert-gold bg-gradient-to-b from-cert-gold/10 to-surface p-6 shadow-[0_0_32px_color-mix(in_srgb,var(--color-cert-gold)_15%,transparent)]">
        <div className="flex items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-cert-gold/15 text-cert-gold-fg"><Sprout className="size-6" /></span>
          <h3 id={`${panel}-h`} className="m-0 font-cert-serif text-2xl font-bold text-cert-gold-fg">Chúc mừng!</h3>
        </div>
        <p className="m-0 text-base leading-relaxed text-fg">
          Bạn đã vượt qua giai đoạn tập sự với kỷ luật vững vàng. Nếu bạn muốn bắt đầu với tiền thật, hãy chuẩn bị kỹ bốn điều dưới đây trước khi nộp tiền.
        </p>
        <div>
          <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls={panel}
            className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-lg bg-cert-gold px-5 text-[15px] font-bold text-cert-deep transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cert-gold">
            {open ? "Thu gọn hướng dẫn" : "Khám phá hướng dẫn mở tài khoản thật an toàn"}
            <ChevronDown aria-hidden="true" className={cx("size-4 transition-transform", open && "rotate-180")} />
          </button>
        </div>
      </div>
      <div id={panel} hidden={!open} className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <h4 className="m-0 text-lg font-semibold">4 bước chuẩn bị trước khi dùng tiền thật</h4>
        <ol className="m-0 mt-4 grid list-none gap-3 p-0 md:grid-cols-2">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-3.5 rounded-xl border border-line bg-sunken p-4">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full border-[1.5px] border-cert-teal font-bold text-cert-teal-fg">{i + 1}</span>
              <div className="flex flex-col gap-1.5">
                <strong className="text-[15px]">{s.title}</strong>
                <span className="text-sm leading-relaxed text-fg-2">{s.body}</span>
              </div>
            </li>
          ))}
        </ol>
        <CertificateRealAccount wrapperClassName="mt-4 flex flex-col items-start gap-2 border-t border-line pt-4"
          className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-cert-teal px-4 text-sm font-semibold text-cert-teal-fg transition hover:bg-cert-teal/10 focus-visible:outline-2 focus-visible:outline-cert-teal"
          note={<span className="text-xs leading-relaxed text-muted">Paper2Pro có thể nhận hoa hồng giới thiệu từ công ty chứng khoán đối tác; mức hoa hồng được công bố trong hộp này.</span>} />
        <p className="m-0 mt-4 rounded-lg bg-sunken px-4 py-3 text-xs leading-relaxed text-muted">
          Nội dung chỉ nhằm mục đích giáo dục, không phải lời khuyên đầu tư và không khuyến nghị mua bán mã nào. Kết quả với tiền ảo không bảo đảm kết quả với tiền thật; đầu tư chứng khoán có thể mất một phần hoặc toàn bộ vốn.
        </p>
      </div>
    </section>
  );
}
