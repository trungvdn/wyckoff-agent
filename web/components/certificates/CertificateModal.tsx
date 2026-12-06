"use client";

// Hộp xem và tải Giấy chứng nhận (#104): tấm bằng, ô họ tên in trên bằng, công tắc hiện tên ở trang xác minh, tải PNG
// (html-to-image, 2160 px), chia sẻ Facebook / LinkedIn bằng link trang xác minh công khai. Cấp 3 có khung chuyển tiếp.
import { Download, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { ApiError, updateCertificate } from "@/lib/api";
import { certVerifyHref } from "@/lib/market";
import type { Certificate, CertTier } from "@/lib/types";
import { ART_H, ART_W, CertificateArt } from "./CertificateArt";
import { RealMoneyBridge } from "./RealMoneyBridge";
import { tone } from "./parts";

const NAME_MAX = 40;

export function CertificateModal({ tier, cert, onClose, onSaved }: {
  tier: CertTier; cert: Certificate; onClose: () => void; onSaved: (c: Certificate) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const art = useRef<HTMLDivElement>(null);
  const [name, setName] = useState(cert.print_name);
  const [show, setShow] = useState(cert.show_name);
  const [busy, setBusy] = useState<"save" | "png" | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  // Modal chỉ mở ở trình duyệt sau khi bấm nút, nên đọc window lúc khởi tạo được
  const [origin] = useState(() => (typeof window === "undefined" ? "" : window.location.origin));
  const t = tone(cert.level);
  const preview = Boolean(cert.preview);
  const verifyUrl = `${origin}${certVerifyHref(cert.code)}`;
  const dirty = name.trim() !== cert.print_name || show !== cert.show_name;

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
  }, []);

  async function save() {
    setBusy("save");
    setMsg(null);
    try {
      const saved = await updateCertificate(cert.level, { print_name: name, show_name: show });
      setName(saved.print_name);
      onSaved(saved);
      setMsg({ ok: true, text: "Đã lưu họ tên in trên bằng." });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof ApiError ? err.message : "Không lưu được, thử lại sau." });
    } finally {
      setBusy(null);
    }
  }

  async function download() {
    const node = art.current;
    if (!node) return;
    setBusy("png");
    setMsg(null);
    try {
      const { toPng } = await import("html-to-image");
      await document.fonts.ready;
      const opts = { pixelRatio: 2, width: ART_W, height: ART_H, style: { transform: "none" } };
      await toPng(node, opts);            // lần đầu nạp font vào bản chụp, lần sau mới đủ
      const url = await toPng(node, opts);
      const a = document.createElement("a");
      a.href = url;
      a.download = `chung-nhan-cap-${cert.level}-${cert.code}.png`;
      a.click();
    } catch {
      setMsg({ ok: false, text: "Không tạo được ảnh. Thử lại sau." });
    } finally {
      setBusy(null);
    }
  }

  const share = (to: "facebook" | "linkedin") => {
    const u = encodeURIComponent(verifyUrl);
    const href = to === "facebook" ? `https://www.facebook.com/sharer/sharer.php?u=${u}` : `https://www.linkedin.com/sharing/share-offsite/?url=${u}`;
    window.open(href, "_blank", "noopener,noreferrer,width=640,height=640");
  };

  return (
    <dialog ref={dialog} aria-labelledby="cert-modal-h" onClose={onClose}
      className="m-auto max-h-[95dvh] w-[min(1140px,96vw)] overflow-y-auto rounded-2xl border border-line bg-bg p-0 text-fg backdrop:bg-cert-deep/85">
      <div className="flex flex-col gap-5 p-4 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 id="cert-modal-h" className="m-0 font-cert-serif text-xl font-bold">
            Chứng nhận Cấp {cert.level} · <span className={t.text}>{tier.name}</span>
          </h2>
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Đóng"
            className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-line-strong text-fg-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-pos">
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>

        <CertificateArt ref={art} cert={cert} name={name} tierName={tier.name} tierEn={tier.en} verifyUrl={verifyUrl} />

        <div className="flex flex-wrap items-end gap-x-6 gap-y-4 rounded-xl border border-line bg-surface p-4 sm:p-5">
          <div className="flex min-w-0 flex-[1_1_340px] flex-col gap-2">
            <label htmlFor="cert-name" className="text-sm font-semibold text-fg-2">Họ và tên in trên bằng</label>
            <div className="flex gap-2">
              <input id="cert-name" type="text" value={name} maxLength={NAME_MAX} disabled={preview} autoComplete="name"
                onChange={(e) => setName(e.target.value)} placeholder="Ví dụ: Nguyễn Minh Anh"
                className="h-11 min-w-0 flex-1 rounded-lg border border-line-strong bg-sunken px-3 text-[15px] text-fg focus-visible:outline-2 focus-visible:outline-pos disabled:opacity-60" />
              <button type="button" onClick={save} disabled={preview || !dirty || busy !== null}
                className="h-11 shrink-0 cursor-pointer rounded-lg border border-line-strong px-4 text-sm font-semibold text-fg hover:enabled:border-muted disabled:cursor-not-allowed disabled:opacity-50">
                {busy === "save" ? "Đang lưu…" : "Lưu"}
              </button>
            </div>
            <label className="flex items-center gap-2 text-xs text-muted">
              <input type="checkbox" checked={show} disabled={preview} onChange={(e) => setShow(e.target.checked)} className="size-4 accent-pos" />
              Hiện họ tên ở trang xác minh công khai (mặc định chỉ hiện cấp, ngày cấp và chỉ số)
            </label>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={download} disabled={busy !== null}
              className={cx("inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg px-4 text-sm font-bold text-cert-deep transition hover:brightness-110 disabled:cursor-progress disabled:opacity-60", t.bg)}>
              <Download aria-hidden="true" className="size-4" />{busy === "png" ? "Đang tạo ảnh…" : "Tải ảnh bằng (PNG)"}
            </button>
            <button type="button" onClick={() => share("facebook")} disabled={preview}
              className="h-11 cursor-pointer rounded-lg border border-line-strong bg-raised px-4 text-sm text-fg hover:enabled:border-muted disabled:cursor-not-allowed disabled:opacity-50">
              Chia sẻ lên Facebook
            </button>
            <button type="button" onClick={() => share("linkedin")} disabled={preview}
              className="h-11 cursor-pointer rounded-lg border border-line-strong bg-raised px-4 text-sm text-fg hover:enabled:border-muted disabled:cursor-not-allowed disabled:opacity-50">
              Chia sẻ lên LinkedIn
            </button>
          </div>
          <p role="status" className={cx("m-0 min-h-5 basis-full text-sm", msg?.ok ? "text-pos" : "text-neg")}>
            {preview ? <span className="text-muted">Chứng nhận mẫu của chế độ xem trước: không lưu tên, không chia sẻ được.</span> : msg?.text}
          </p>
        </div>

        {cert.level === 3 && <RealMoneyBridge />}
      </div>
    </dialog>
  );
}
