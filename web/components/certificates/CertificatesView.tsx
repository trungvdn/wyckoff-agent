"use client";

// Trang Chứng nhận & Lộ trình thực chiến (#104, /hanh-trinh/chung-nhan): tóm tắt, ba thẻ cấp, quy định bài thi, miễn trừ.
// Admin trên máy bật WYCKOFF_CERT_DEV thấy nút [Test] Mở khóa toàn bộ: xoay vòng tiến độ thật -> đủ tiêu chí chờ thi ->
// đã có đủ chứng nhận (dữ liệu xem trước từ API, không ghi gì).
import { useState } from "react";
import { UnderlineTabs } from "@/components/ui/UnderlineTabs";
import { ApiError, getCertificates } from "@/lib/api";
import { fmtInt } from "@/lib/format";
import { CERT_HREF, JOURNEY_HREF } from "@/lib/market";
import type { Certificate, CertificatesView as View, CertPreview, CertTier } from "@/lib/types";
import { CertificateModal } from "./CertificateModal";
import { TierCard } from "./TierCard";
import Link from "next/link";

const NEXT_MODE: Record<string, CertPreview | null> = { none: "ready", ready: "issued", issued: null };
const MODE_LABEL: Record<string, string> = {
  none: "[Test] Mở khóa toàn bộ: đủ tiêu chí, chờ thi",
  ready: "[Test] Mở khóa toàn bộ: đã cấp chứng nhận",
  issued: "[Test] Trở về tiến độ thật",
};

export function CertificatesView({ initial }: { initial: View }) {
  const [data, setData] = useState(initial);
  const [openLevel, setOpenLevel] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mode = data.preview ?? "none";
  const opened: CertTier | undefined = data.tiers.find((t) => t.level === openLevel);

  async function cycle() {
    setBusy(true);
    setError(null);
    try {
      setData(await getCertificates(NEXT_MODE[mode]));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không tải được chế độ xem trước.");
    } finally {
      setBusy(false);
    }
  }

  function saved(c: Certificate) {
    setData((d) => ({ ...d, tiers: d.tiers.map((t) => (t.level === c.level ? { ...t, certificate: c } : t)) }));
  }

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex max-w-[680px] flex-col gap-2">
          <h1 className="m-0 font-cert-serif text-[28px] leading-tight font-bold">Chứng nhận &amp; Lộ trình thực chiến</h1>
          <p className="m-0 leading-relaxed text-fg-2">
            Mỗi cấp có hai bước: đạt đủ tiêu chí luyện tập, rồi vượt qua bài thi tổng hợp do máy chủ chấm. Chỉ khi đạt điểm bài thi, chứng nhận mới được cấp.
          </p>
        </div>
        {data.can_preview && (
          <div className="flex flex-col items-end gap-1">
            <button type="button" onClick={cycle} disabled={busy}
              className="min-h-9 cursor-pointer rounded-md border border-dashed border-cert-gold px-3 text-xs text-cert-gold-fg hover:bg-cert-gold/10 disabled:cursor-progress disabled:opacity-60">
              {MODE_LABEL[mode]}
            </button>
            <span className="text-[11px] text-faint">Chỉ admin, khi bật WYCKOFF_CERT_DEV=1 · chỉ xem trước, không cấp thật</span>
            {error && <span role="alert" className="text-xs text-neg">{error}</span>}
          </div>
        )}
      </div>

      <UnderlineTabs label="Hành trình đầu tư" tabs={[
        { key: "path", label: "Đường mòn", href: JOURNEY_HREF, active: false },
        { key: "cert", label: "Chứng nhận", href: CERT_HREF, active: true },
      ]} />

      <dl className="m-0 grid gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1 rounded-xl border border-line bg-surface px-4 py-3.5">
          <dt className="text-xs text-muted">Chứng nhận đã cấp</dt>
          <dd className="m-0 text-2xl font-bold tabular-nums">{fmtInt(data.issued)}/3</dd>
        </div>
        <div className="flex flex-col gap-1 rounded-xl border border-line bg-surface px-4 py-3.5">
          <dt className="text-xs text-muted">Hạt Mầm tích lũy</dt>
          <dd className="m-0 text-2xl font-bold tabular-nums">{fmtInt(data.seeds_total)}</dd>
        </div>
        <div className="flex flex-col gap-1 rounded-xl border border-line bg-surface px-4 py-3.5">
          <dt className="text-xs text-muted">Việc gần nhất còn thiếu</dt>
          <dd className="m-0 text-[15px] leading-snug font-semibold">
            {data.next ? <Link href={data.next.path} className="text-fg hover:text-cta">{data.next.label}</Link> : "Đã đủ cả 3 chứng nhận"}
          </dd>
        </div>
      </dl>

      <div className="grid gap-5 lg:grid-cols-2">
        {data.tiers.map((t) => (
          <TierCard key={`${t.level}-${mode}`} tier={t} preview={Boolean(data.preview)} onOpen={() => setOpenLevel(t.level)} />
        ))}
      </div>

      <section aria-labelledby="cert-rules-h" className="flex flex-col gap-3.5 rounded-xl border border-line bg-surface p-5">
        <h2 id="cert-rules-h" className="m-0 text-base font-semibold">Quy định bài thi tổng hợp</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <thead>
              <tr className="text-left text-muted">
                <th scope="col" className="border-b border-line px-2.5 py-2 font-semibold">Cấp</th>
                <th scope="col" className="border-b border-line px-2.5 py-2 font-semibold">Nội dung</th>
                <th scope="col" className="border-b border-line px-2.5 py-2 text-right font-semibold">Thời gian</th>
                <th scope="col" className="border-b border-line px-2.5 py-2 text-right font-semibold">Điểm đạt</th>
              </tr>
            </thead>
            <tbody>
              {data.tiers.map((t) => (
                <tr key={t.level} className="border-b border-grid last:border-0">
                  <td className="px-2.5 py-2.5">{t.level} · {t.name}</td>
                  <td className="px-2.5 py-2.5 text-fg-2">{t.exam.content}</td>
                  <td className="px-2.5 py-2.5 text-right tabular-nums">{fmtInt(t.exam.minutes)} phút</td>
                  <td className="px-2.5 py-2.5 text-right font-semibold tabular-nums">{fmtInt(t.exam.pass_score)}/100</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="m-0 text-xs leading-relaxed text-muted">
          Đề rút ngẫu nhiên từ ngân hàng câu hỏi, đáp án chỉ ở máy chủ. Trượt thì thi lại sau {fmtInt(data.rules.retry_hours)} giờ, tối đa {fmtInt(data.rules.week_attempts)} lần mỗi cấp trong 7 ngày. Hết giờ thì bài tự nộp.
        </p>
      </section>

      <p className="m-0 max-w-[900px] text-xs leading-relaxed text-faint">
        Chứng nhận của Paper2Pro Academy ghi nhận hoạt động học tập và luyện tập trên Paper2Pro. Đây không phải chứng chỉ hành nghề chứng khoán do Ủy ban Chứng khoán Nhà nước cấp và không phải lời khuyên đầu tư.
      </p>

      {opened?.certificate && (
        <CertificateModal tier={opened} cert={opened.certificate} onClose={() => setOpenLevel(null)} onSaved={saved} />
      )}
    </div>
  );
}
