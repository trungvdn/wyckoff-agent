"use client";

// Video hướng dẫn trang Đầu tư giả lập: nút nhỏ cạnh tiêu đề, bấm mở hộp phát video. Đóng hộp thì gỡ khung video khỏi
// cây (không chỉ ẩn) nên video, tiếng YouTube dừng hẳn.
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { PlayCircle, X } from "lucide-react";
import { fmtClock } from "@/lib/format";

/**
 * Link video: YouTube (watch?v=, youtu.be/, shorts/, embed/) hoặc file video trực tiếp (.mp4, .webm).
 * Mặc định là bản dựng của remotion/ (`npm run render:dau-tu-gia-lap`) chép vào web/public/videos/ (không commit).
 */
const GUIDE_VIDEO_URL = "/videos/huong-dan-dau-tu-gia-lap.mp4";

/** Mốc chuyển nhanh, giây tính từ đầu video. Đổi video thì sửa theo các chương của video mới. */
const GUIDE_CHAPTERS: { at: number; label: string }[] = [
  { at: 44, label: "Đặt lệnh Mua/Bán" },
  { at: 66, label: "Dùng Margin" },
  { at: 95, label: "Thiết lập Quy tắc bán" },
];

const TITLE = "Hướng dẫn giao dịch trên Đầu tư giả lập";

/** Mã video YouTube trong link, null nếu không phải link YouTube. */
function youtubeId(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url, "http://localhost");
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www\.|m\.)/, "");
  if (host === "youtu.be") return u.pathname.slice(1).split("/")[0] || null;
  if (host !== "youtube.com" && host !== "youtube-nocookie.com") return null;
  if (u.pathname === "/watch") return u.searchParams.get("v");
  const m = u.pathname.match(/^\/(?:embed|shorts|live)\/([^/?#]+)/);
  return m ? m[1] : null;
}

function Player({ url, start, seq }: { url: string; start: number; seq: number }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const yt = youtubeId(url);

  // File trực tiếp: tua tới mốc vừa chọn rồi phát tiếp
  useEffect(() => {
    const v = ref.current;
    if (!v || seq === 0) return;
    v.currentTime = start;
    void v.play().catch(() => {});
  }, [start, seq]);

  if (yt) {
    // YouTube không tua được từ ngoài iframe khi chưa dùng IFrame API: dựng lại iframe với tham số start
    const src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(yt)}?autoplay=1&rel=0&start=${start}`;
    return (
      <iframe
        key={seq}
        src={src}
        title={TITLE}
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        className="absolute inset-0 h-full w-full border-0"
      />
    );
  }
  if (failed) {
    // Chưa có file trên server (web/public/videos/ không commit) hoặc link hỏng: báo trong khung, giữ nguyên kích thước
    return (
      <p role="alert" className="absolute inset-0 m-0 flex items-center justify-center bg-raised px-4 text-center text-sm text-fg-2">
        Chưa tải được video hướng dẫn. Thử lại sau.
      </p>
    );
  }
  return (
    <video ref={ref} src={url} controls autoPlay playsInline preload="metadata" onError={() => setFailed(true)}
      className="absolute inset-0 h-full w-full bg-black">
      Trình duyệt không phát được video này.
    </video>
  );
}

function GuideDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [jump, setJump] = useState({ start: 0, seq: 0 });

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
      aria-labelledby="guide-video-title"
      onClose={onClose}
      onClick={onBackdrop}
      // Rộng tối đa 48rem, hẹp lại theo chiều cao màn hình (điện thoại xoay ngang) để video, thanh điều khiển và các
      // chương cùng vừa màn hình; còn thiếu chỗ thì cuộn trong hộp
      className="m-auto max-h-[calc(100dvh-32px)] w-full max-w-[min(48rem,calc(100vw-32px),calc((100dvh-10rem)*16/9))] overflow-y-auto rounded-xl border border-line bg-surface p-0 text-sm text-fg backdrop:bg-black/70"
    >
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h2 id="guide-video-title" className="m-0 text-base font-semibold">{TITLE}</h2>
        <button
          type="button"
          aria-label="Đóng video hướng dẫn"
          onClick={() => ref.current?.close()}
          className="inline-flex size-9 shrink-0 max-sm:size-10 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-raised hover:text-fg focus-visible:outline-2 focus-visible:outline-pos"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
      </div>
      <div className="relative aspect-video w-full bg-black">
        <Player url={GUIDE_VIDEO_URL} start={jump.start} seq={jump.seq} />
      </div>
      {GUIDE_CHAPTERS.length > 0 && (
        <nav aria-label="Chương của video" className="flex flex-wrap gap-2 px-4 py-3">
          {/* Nút chỉ là lệnh tua (người dùng còn tự kéo thanh thời gian), nên không giữ trạng thái "đang chọn" */}
          {GUIDE_CHAPTERS.map((c) => (
            <button
              key={c.at}
              type="button"
              onClick={() => setJump((j) => ({ start: c.at, seq: j.seq + 1 }))}
              className="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-md border border-line-strong px-3 text-sm text-fg-2 transition-colors hover:border-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-pos max-sm:min-h-10"
            >
              <span className="font-mono text-xs text-pos tabular-nums">{fmtClock(c.at)}</span>
              {c.label}
            </button>
          ))}
        </nav>
      )}
    </dialog>
  );
}

/** Nút "Video hướng dẫn" cạnh tiêu đề trang; hộp phát chỉ nằm trong cây khi đang mở. */
export function GuideVideoButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        title="Video hướng dẫn"
        // Cao 28px để không đẩy hàng tiêu đề; lớp giả before mở rộng vùng bấm thêm 6px mỗi phía. Dưới md chỉ hiện icon
        // để hàng tiêu đề vẫn một dòng ở khổ 600-740px.
        className="relative inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-line-strong px-3 text-sm font-medium text-fg-2 transition-colors before:absolute before:-inset-1.5 before:content-[''] hover:border-pos hover:text-pos focus-visible:outline-2 focus-visible:outline-pos max-md:px-1.5"
      >
        <PlayCircle aria-hidden="true" className="size-4" />
        <span className="max-md:sr-only">Video hướng dẫn</span>
      </button>
      {open && <GuideDialog onClose={() => setOpen(false)} />}
    </>
  );
}
