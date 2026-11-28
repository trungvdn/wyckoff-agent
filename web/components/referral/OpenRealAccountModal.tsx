"use client";

// Hộp Chuyển sang tài khoản thật (#87, docs/referral.md#giao-diện), bố cục theo thiết kế gốc: hai cột Đã có tài khoản
// (Kết nối DNSE) và Chưa có tài khoản (đối tác eKYC), dưới là Trước khi đầu tư thật. Trung lập: đối tác xếp theo tên (API
// đã xếp), không có chữ "tốt nhất", "nên chọn"; có dòng công bố hoa hồng. Nút mở `/api/partners/go/<mã>` ở tab mới: server
// ghi lượt bấm rồi chuyển hướng tới cổng đăng ký của CTCK, link thật không nằm trong trang.
// Cột Đã có tài khoản (Kết nối DNSE) và nhãn Đồng bộ danh mục chỉ hiện với admin (`can_connect`): người dùng khác chưa
// kết nối được cho tới khi có đối tác cung cấp OAuth (#47, #91), nên cột trái của họ là thông tin mở tài khoản bằng CCCD.
import { ArrowUpRight, IdCard, Info, PlugZap, ScanFace, ShieldCheck, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, type MouseEvent } from "react";
import { cx } from "@/components/ui/Card";
import { ACCOUNT_BROKER_HREF, lessonHref } from "@/lib/market";
import { partnerGoHref, type ReferralPlacement } from "@/lib/referral";
import type { PartnersInfo } from "@/lib/types";

// Bài của khóa Nhập môn chứng khoán (docs/intro/); dòng không có bài phù hợp thì không có link
const BEFORE_REAL: { text: string; lesson?: string }[] = [
  { text: "Cổ phiếu mua về sau T+2, tiền bán cũng về sau T+2.", lesson: "2-5" },
  { text: "Mỗi lệnh có phí của công ty chứng khoán, lệnh bán có thêm thuế 0,1%." },
  { text: "Giá bị giới hạn bởi trần và sàn của từng sàn giao dịch.", lesson: "2-4" },
  { text: "Kết quả ở tài khoản ảo không bảo đảm kết quả khi đầu tư thật. Bạn có thể mất vốn." },
];

// Cột trái của người chưa kết nối được DNSE: mở tài khoản bằng CCCD diễn ra thế nào, không có số liệu quảng cáo
const EKYC_STEPS = [
  { icon: IdCard, text: "Chuẩn bị CCCD gắn chip, số điện thoại và email của bạn." },
  { icon: ScanFace, text: "Chụp hai mặt CCCD và xác thực khuôn mặt trên trang của công ty chứng khoán." },
  { icon: ShieldCheck, text: "Wyckoff Agent không nhận ảnh CCCD hay dữ liệu khuôn mặt của bạn." },
] as const;

const PANEL = "flex flex-col gap-3 rounded-xl border border-line bg-sunken/50 p-4";
// Thẻ Trước khi đầu tư thật đệm mỏng hơn để cả hộp vừa màn hình laptop 13 inch
const PANEL_COMPACT = "flex flex-col gap-2 rounded-xl border border-line bg-sunken/50 p-3.5";
const OUTLINE_BTN =
  "inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-line-strong px-4 text-sm font-semibold text-fg transition-colors hover:border-pos/60 hover:text-pos focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos";

// Nút Mở tài khoản: nền xanh ngọc mờ, viền xanh; hover tô đặc màu `pos` với chữ `on-pos` (token, không dùng màu Tailwind cứng)
const CTA_BTN =
  "inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-pos/40 bg-pos/15 px-4 text-sm font-medium text-pos transition-colors hover:bg-pos hover:text-on-pos focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos";

export function OpenRealAccountModal({ info, placement, onClose }: { info: PartnersInfo; placement: ReferralPlacement; onClose: () => void }) {
  const { partners, can_connect: canConnect } = info;
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  // Bấm ra ngoài (vùng nền của <dialog>) thì đóng; Esc do <dialog> tự xử lý qua sự kiện close
  const onBackdrop = (e: MouseEvent<HTMLDialogElement>) => {
    if (e.target === e.currentTarget) ref.current?.close();
  };
  return (
    <dialog
      ref={ref}
      aria-labelledby="real-account-title"
      aria-describedby="real-account-intro"
      onClose={onClose}
      onClick={onBackdrop}
      className={cx(
        "m-auto max-h-[calc(100dvh-32px)] w-full max-w-[min(52rem,calc(100vw-32px))] overflow-y-auto rounded-2xl border border-line bg-surface p-0 text-sm text-fg shadow-2xl backdrop:bg-black/70",
      )}
    >
      <div className="flex flex-col gap-4 p-6 max-sm:p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2 id="real-account-title" className="m-0 text-lg font-semibold">Chuyển sang tài khoản thật</h2>
            <p id="real-account-intro" className="m-0 leading-relaxed text-fg-2">
              Đầu tư giả lập dùng tiền ảo. Muốn giao dịch bằng tiền thật, bạn cần tài khoản tại một công ty chứng khoán.
            </p>
          </div>
          <button
            type="button"
            aria-label="Đóng"
            onClick={() => ref.current?.close()}
            className="-mt-1 -mr-2 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-raised hover:text-fg focus-visible:outline-2 focus-visible:outline-pos"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>

        <div className="grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          {canConnect ? (
            <section aria-labelledby="real-account-have" className={PANEL}>
              <h3 id="real-account-have" className="m-0 text-sm font-semibold">Đã có tài khoản chứng khoán</h3>
              <p className="m-0 leading-relaxed text-fg-2">
                Kết nối để đồng bộ danh mục thật vào Nắm giữ, theo dõi quy tắc bán như ở tài khoản tập luyện. Chỉ đọc, không đặt lệnh.
              </p>
              <Link href={ACCOUNT_BROKER_HREF} onClick={() => ref.current?.close()} className={cx(OUTLINE_BTN, "w-full")}>
                <PlugZap aria-hidden="true" className="size-4" />
                Kết nối DNSE
              </Link>
              <p className="m-0 text-xs text-muted">Hiện chỉ hỗ trợ DNSE.</p>
            </section>
          ) : (
            <section aria-labelledby="real-account-ekyc" className={PANEL}>
              <h3 id="real-account-ekyc" className="m-0 text-sm font-semibold">Mở tài khoản bằng CCCD (eKYC)</h3>
              <ul className="m-0 flex list-none flex-col gap-3 p-0">
                {EKYC_STEPS.map(({ icon: Icon, text }) => (
                  <li key={text} className="flex gap-3">
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-pos-soft text-pos">
                      <Icon aria-hidden="true" className="size-4" />
                    </span>
                    <span className="leading-relaxed text-fg-2">{text}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="real-account-new" className={PANEL}>
            <h3 id="real-account-new" className="m-0 text-sm font-semibold">Chưa có tài khoản: mở tài khoản eKYC</h3>
            <ul className="m-0 flex list-none flex-col p-0">
              {partners.map((p) => (
                <li key={p.code} className="flex flex-wrap items-center gap-3 border-b border-line py-3 first:pt-1 last:border-b-0 last:pb-1">
                  <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-lg bg-raised text-sm font-semibold text-fg-2">
                    {/* Chưa có logo: chữ đầu của mã (tên thường bắt đầu bằng "Công ty…") */}
                    {p.code.slice(0, 1).toUpperCase()}
                  </span>
                  <div className="flex min-w-0 flex-1 basis-40 flex-col gap-0.5">
                    <span className="font-semibold">{p.name}</span>
                    {canConnect && p.syncs && (
                      <span className="w-fit rounded-md bg-pos-soft px-2 py-0.5 text-xs font-medium text-pos-hover">Đồng bộ danh mục được</span>
                    )}
                    {p.description && <span className="leading-relaxed text-fg-2">{p.description}</span>}
                  </div>
                  <a
                    href={partnerGoHref(p.code, placement)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cx(CTA_BTN, "max-sm:w-full")}
                  >
                    Mở tài khoản
                    <ArrowUpRight aria-hidden="true" className="size-4" />
                    <span className="sr-only">tại {p.name} (mở tab mới)</span>
                  </a>
                </li>
              ))}
            </ul>
            <p className="m-0 flex gap-1.5 text-xs leading-relaxed text-muted">
              <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
              <span>
                Xếp theo tên. Chúng tôi nhận hoa hồng khi bạn mở tài khoản qua các link này.
                {/* Người dùng thường đã đọc ở cột trái */}
                {canConnect && " Việc xác minh CCCD và khuôn mặt diễn ra trên trang của công ty chứng khoán, ứng dụng không nhận dữ liệu này."}
              </span>
            </p>
          </section>
        </div>

        <section aria-labelledby="real-account-before" className={PANEL_COMPACT}>
          <h3 id="real-account-before" className="m-0 text-sm font-semibold">Trước khi đầu tư thật</h3>
          <ul className="m-0 flex list-disc flex-col gap-1.5 pl-5 leading-relaxed text-fg-2 marker:text-muted">
            {BEFORE_REAL.map(({ text, lesson }) => (
              <li key={text}>
                {text}
                {lesson && (
                  <>
                    {" "}
                    <Link
                      href={lessonHref("nhap-mon", lesson)}
                      onClick={() => ref.current?.close()}
                      className="font-medium text-pos underline underline-offset-2 hover:text-pos-hover"
                    >
                      Bài học<span className="sr-only"> {lesson.replace("-", ".")}</span>
                    </Link>
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>

        <p className="m-0 text-xs leading-relaxed text-muted">
          Mở tài khoản, eKYC, điều khoản và phí do công ty chứng khoán quản lý. Wyckoff Agent không phải công ty chứng khoán và
          không khuyến nghị mua bán.
        </p>
      </div>
    </dialog>
  );
}
