"use client";

// Hộp Mở tài khoản thật (#87, docs/referral.md#giao-diện). Trung lập: đối tác xếp theo tên (API đã xếp), không có chữ
// "tốt nhất", "nên chọn"; mỗi đối tác có dòng công bố hoa hồng. Nút mở `/api/partners/go/<mã>` ở tab mới: server ghi lượt
// bấm rồi chuyển hướng tới cổng đăng ký của CTCK, link thật không nằm trong trang.
// Kết nối, đồng bộ danh mục DNSE chỉ hiện với admin (`can_connect`): người dùng khác chưa kết nối được cho tới khi có
// đối tác cung cấp OAuth (#47, #91), nên không nhắc tới.
import { ArrowUpRight, BadgeCheck, Link2, ScanFace, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, type MouseEvent } from "react";
import { ACCOUNT_BROKER_HREF } from "@/lib/market";
import { partnerGoHref, type ReferralPlacement } from "@/lib/referral";
import type { PartnersInfo } from "@/lib/types";

const FACTS = [
  {
    icon: ScanFace,
    title: "eKYC trên trang của công ty chứng khoán",
    body: "Chụp CCCD và xác thực khuôn mặt diễn ra ở cổng đăng ký của công ty chứng khoán. Wyckoff Agent không nhận ảnh hay dữ liệu sinh trắc của bạn.",
  },
  {
    icon: Link2,
    title: "Đồng bộ danh mục khi có kết nối",
    body: "Với công ty có nhãn Đồng bộ danh mục (hiện chỉ DNSE), bạn kết nối tài khoản để danh mục thật hiện ở Nắm giữ.",
    connectOnly: true,
  },
  {
    icon: BadgeCheck,
    title: "Vẫn học và tập ở đây",
    body: "Đầu tư giả lập, khóa học và phân tích Wyckoff giữ nguyên khi bạn có tài khoản thật.",
  },
] as const;

export function OpenRealAccountModal({ info, placement, onClose }: { info: PartnersInfo; placement: ReferralPlacement; onClose: () => void }) {
  const { partners, can_connect: canConnect } = info;
  const facts = FACTS.filter((f) => canConnect || !("connectOnly" in f));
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
      className="m-auto max-h-[calc(100dvh-32px)] w-full max-w-[min(32rem,calc(100vw-32px))] overflow-y-auto rounded-2xl border border-line bg-surface p-0 text-sm text-fg shadow-2xl backdrop:bg-black/70"
    >
      <div className="flex flex-col gap-5 p-6 max-sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1.5">
            <h2 id="real-account-title" className="m-0 text-lg font-semibold">Mở tài khoản thật</h2>
            <p id="real-account-intro" className="m-0 leading-relaxed text-fg-2">
              Đầu tư giả lập dùng tiền ảo. Muốn giao dịch bằng tiền thật, bạn cần tài khoản tại một công ty chứng khoán.
            </p>
          </div>
          <button
            type="button"
            aria-label="Đóng"
            onClick={() => ref.current?.close()}
            className="-mt-1 -mr-2 inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-raised hover:text-fg focus-visible:outline-2 focus-visible:outline-pos"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>

        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {facts.map(({ icon: Icon, title, body }) => (
            <li key={title} className="flex gap-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-pos-soft text-pos">
                <Icon aria-hidden="true" className="size-4" />
              </span>
              <span className="flex flex-col gap-0.5">
                <span className="font-semibold">{title}</span>
                <span className="leading-relaxed text-fg-2">{body}</span>
              </span>
            </li>
          ))}
        </ul>

        <section aria-labelledby="real-account-partners" className="flex flex-col gap-2">
          <h3 id="real-account-partners" className="m-0 text-xs font-semibold tracking-wide text-muted uppercase">
            Chưa có tài khoản · Công ty chứng khoán đối tác
          </h3>
          {partners.map((p) => (
            <div key={p.code} className="flex flex-col gap-3 rounded-xl border border-line bg-sunken/60 p-4">
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-semibold">{p.name}</span>
                  {canConnect && p.syncs && <span className="rounded-md bg-pos-soft px-2 py-0.5 text-xs font-medium text-pos-hover">Đồng bộ danh mục</span>}
                </div>
                {p.description && <p className="m-0 leading-relaxed text-fg-2">{p.description}</p>}
              </div>
              <a
                href={partnerGoHref(p.code, placement)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg bg-pos px-[18px] text-sm font-semibold text-on-pos transition-colors hover:bg-pos-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos"
              >
                Tiếp tục mở tài khoản tại {p.name}
                <ArrowUpRight aria-hidden="true" className="size-4" />
                <span className="sr-only">(mở tab mới)</span>
              </a>
              <p className="m-0 text-xs leading-relaxed text-muted">Chúng tôi nhận hoa hồng khi bạn mở tài khoản qua link này.</p>
            </div>
          ))}
        </section>

        {canConnect && <p className="m-0 leading-relaxed text-fg-2">
          Đã có tài khoản DNSE?{" "}
          <Link href={ACCOUNT_BROKER_HREF} className="font-semibold text-pos underline underline-offset-2 hover:text-pos-hover">Kết nối DNSE</Link>
          {" "}để đồng bộ danh mục vào Nắm giữ.
        </p>}

        <p className="m-0 border-t border-line pt-4 text-xs leading-relaxed text-muted">
          Nút trên mở cổng đăng ký chính thức của công ty chứng khoán ở tab mới. Mở tài khoản, eKYC, điều khoản và phí do công ty
          chứng khoán quản lý. Wyckoff Agent không phải công ty chứng khoán và không khuyến nghị mua bán.
        </p>
      </div>
    </dialog>
  );
}
