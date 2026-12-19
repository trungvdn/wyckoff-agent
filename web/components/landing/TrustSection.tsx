// Minh bạch và cam kết: ba cam kết của Paper2Pro. Server Component.
import { ChevronDown, Database, Scale, ShieldCheck } from "lucide-react";
import { CARD, ModeBadge, SectionHead, WRAP } from "./parts";

const ITEMS = [
  {
    icon: ShieldCheck, title: "Không rủi ro tài chính khi luyện tập",
    body: "Môi trường vốn ảo và danh mục theo dõi thực tế được tách rạch ròi, có nhãn riêng ở mọi màn hình. Tiền ảo không bao giờ lẫn với tài sản thật của bạn.",
    extra: <div className="flex flex-wrap gap-2"><ModeBadge mode="paper" /><ModeBadge mode="real" /></div>,
  },
  {
    icon: Database, title: "Dữ liệu chuẩn xác, minh bạch độ trễ",
    body: "Giá lấy từ DNSE, lệnh vốn ảo khớp theo nến phút thật sau phiên. Mỗi màn hình ghi rõ trạng thái dữ liệu (đang phiên, đã đóng cửa) và nguồn báo cáo tài chính.",
  },
  {
    icon: Scale, title: "Công cụ hỗ trợ quyết định, không phím hàng",
    body: "Paper2Pro không khuyến nghị mua bán, không xếp hạng \"mã tốt nhất\". Chúng tôi trang bị phương pháp luận (BCTC, Wyckoff, quản trị rủi ro) để bạn tự chủ.",
  },
];

export function TrustSection() {
  return (
    <section aria-labelledby="cam-ket-title" className="bg-bg py-20 lg:py-28">
      <div className={WRAP}>
        <SectionHead id="cam-ket-title" kicker="Minh bạch & Cam kết" title="Xây để bạn tin, không để bạn phụ thuộc" />
        <div className="divide-y divide-line border-y border-line sm:hidden">
          {ITEMS.map(it => (
            <details key={it.title} name="commitments" className="group">
              <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 py-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
                <it.icon className="size-5 shrink-0 text-path-4" aria-hidden="true" />
                {it.title}
                <ChevronDown className="ml-auto size-4 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden="true" />
              </summary>
              <div className="pb-5 pl-8 text-sm leading-relaxed text-muted">
                <p>{it.body}</p>
                {it.extra && <div className="mt-3">{it.extra}</div>}
              </div>
            </details>
          ))}
        </div>
        <ul className="hidden gap-5 sm:grid md:grid-cols-3">
          {ITEMS.map((it) => (
            <li key={it.title} className={`${CARD} flex flex-col p-6`}>
              <span className="grid size-12 place-items-center rounded-xl bg-pos-soft text-path-4"><it.icon className="size-6" aria-hidden="true" strokeWidth={1.8} /></span>
              <h3 className="mt-5 text-lg leading-snug font-bold">{it.title}</h3>
              <p className="mt-2 leading-relaxed text-muted">{it.body}</p>
              {it.extra && <div className="mt-auto pt-4">{it.extra}</div>}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
