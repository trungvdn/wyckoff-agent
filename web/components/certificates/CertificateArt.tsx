"use client";

// Tấm bằng Giấy chứng nhận (#104): khổ cố định 1080 × 720 px (tỷ lệ 3:2) để ảnh PNG tải về luôn giống nhau, thu nhỏ theo
// chiều rộng khung bằng transform. Nền navy, ánh xanh ngọc, viền đôi vàng kim (Cấp 3) hoặc xanh ngọc (Cấp 1, 2).
import { forwardRef, useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtDate } from "@/lib/format";
import type { Certificate } from "@/lib/types";
import { CertQr, CertSeal, Sprout, tone } from "./parts";

export const ART_W = 1080;
export const ART_H = 720;

export const CertificateArt = forwardRef<HTMLDivElement, {
  cert: Certificate; name: string; tierName: string; tierEn: string; verifyUrl: string;
}>(function CertificateArt({ cert, name, tierName, tierEn, verifyUrl }, ref) {
  const t = tone(cert.level);
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => setScale(Math.min(1, el.clientWidth / ART_W));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const shown = name.trim() || "Họ và tên của bạn";

  return (
    <div ref={box} className="w-full" style={{ height: ART_H * scale }}>
      <div ref={ref} style={{ width: ART_W, height: ART_H, transform: `scale(${scale})`, transformOrigin: "top left" }}
        className={cx("box-border rounded-md p-3.5 font-cert-sans text-cert-paper",
          "bg-[radial-gradient(120%_90%_at_50%_0%,var(--color-cert-emerald)_0%,var(--color-cert-navy)_55%,var(--color-cert-deep)_100%)]")}>
        <div className={cx("box-border h-full rounded-[3px] border-2 p-1.5", t.border)}>
          <div className={cx("box-border flex h-full flex-col items-center border px-16 pt-8 pb-6 text-center", t.gold ? "border-cert-gold/40" : "border-cert-teal/40")}>
            <div className={cx("flex items-center gap-2.5", t.text)}>
              <Sprout className="size-[30px]" />
              <span className="text-xl font-bold tracking-[0.28em] text-cert-paper">PAPER2PRO</span>
              <span className="pt-0.5 text-[11px] tracking-[0.3em]">ACADEMY</span>
            </div>
            <h2 className={cx("m-0 mt-6 font-cert-serif text-[38px] font-bold tracking-[0.06em]", t.text)}>CHỨNG NHẬN NĂNG LỰC ĐẦU TƯ</h2>
            <p className="m-0 mt-1.5 text-xs tracking-[0.42em] text-cert-paper/60">CERTIFICATE OF INVESTMENT READINESS</p>
            <p className="m-0 mt-6 text-sm text-cert-paper/75 italic">Trân trọng chứng nhận</p>
            <p className={cx("m-0 mt-1.5 max-w-full truncate font-cert-serif text-[50px] leading-[1.15] font-semibold italic", name.trim() ? "text-cert-paper" : "text-cert-paper/35")}>{shown}</p>
            <div className={cx("mt-2 h-px w-[420px] bg-gradient-to-r from-transparent to-transparent", t.gold ? "via-cert-gold" : "via-cert-teal")} />
            <p className="m-0 mt-4 text-sm text-cert-paper/75">đã hoàn thành lộ trình và đạt danh hiệu</p>
            <p className="m-0 mt-1.5 text-[22px] font-bold">Cấp {cert.level} · {tierName}</p>
            <p className="m-0 text-[13px] text-cert-paper/60 italic">{tierEn}</p>
            <div className={cx("mt-5 flex border-y", t.gold ? "border-cert-gold/40" : "border-cert-teal/40")}>
              {cert.stats.map((s, i) => (
                <div key={i} className="flex w-[220px] flex-col gap-0.5 px-2 py-3">
                  <span className={cx("text-[22px] font-bold tabular-nums", t.text)}>{s.value}</span>
                  <span className="text-xs text-cert-paper/60">{s.label}</span>
                </div>
              ))}
            </div>
            <div className="mt-auto flex w-full items-end justify-between">
              <div className="flex w-[240px] flex-col gap-1 text-left text-xs text-cert-paper/60">
                <span>Mã chứng nhận</span>
                <span className="text-[15px] font-semibold tracking-wide text-cert-paper">{cert.code}</span>
                <span className="mt-1.5">Ngày cấp</span>
                <span className="text-[15px] font-semibold text-cert-paper">{fmtDate(cert.issued_at)}</span>
              </div>
              <CertSeal year={cert.issued_at.slice(0, 4)} className={cx("size-[132px]", t.text)} />
              <div className="flex w-[240px] flex-col items-end gap-1.5">
                <div className="rounded bg-cert-paper p-1"><CertQr value={verifyUrl} className="size-[84px]" /></div>
                <span className="text-[11px] text-cert-paper/60">Quét để xác minh chứng nhận</span>
              </div>
            </div>
            <p className="m-0 mt-3.5 text-[10.5px] text-cert-paper/50">
              Ghi nhận hoạt động học tập và luyện tập với tiền ảo trên Paper2Pro. Không phải chứng chỉ hành nghề chứng khoán, không phải lời khuyên đầu tư.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
});
