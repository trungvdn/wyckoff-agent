"use client";

// Nút Hỗ trợ và góp ý (docs/feedback.md) ở góc dưới bên phải mọi trang có menu: bấm mở hộp "Paper2Pro Lắng Nghe" để gửi câu
// hỏi, đề xuất hoặc báo lỗi. Gửi kèm trang đang mở, cỡ cửa sổ và giao diện (User-Agent máy chủ tự lấy). Gửi xong hiện lời
// cảm ơn rồi tự đóng sau 3 giây.
import { EyeOff, Loader2, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { ApiError, getSession, sendFeedback } from "@/lib/api";
import {
  FEEDBACK_CATEGORIES, FEEDBACK_CONTACT_MAX, FEEDBACK_MAX, FEEDBACK_MIN, FEEDBACK_RATINGS, type FeedbackCategory,
} from "@/lib/feedback";
import { fmtInt } from "@/lib/format";
import { isBarePage } from "@/lib/market";
import { SUPPORT_OPEN_EVENT, setSupportHidden } from "@/lib/support";
import { MamMascot } from "./MamMascot";

const CLOSE_AFTER_MS = 3000;

/** Ảnh đại diện tròn của Cáo Mầm (viền xanh ngọc, nền tối). */
function MascotAvatar({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cx("grid flex-none place-items-end justify-center overflow-hidden rounded-full border border-brand/40 bg-brand-bg", className)}>
      <MamMascot size="xs" />
    </span>
  );
}

/** Đóng hộp: con trỏ về nút đã mở (điểm mở trên trang còn hiện), không thì về nút nổi. */
function refocusAfterClose(opener: { current: HTMLElement | null }, fab: { current: HTMLButtonElement | null }) {
  const back = opener.current;
  opener.current = null;
  if (back && back.isConnected && back.offsetParent !== null) back.focus();
  else fab.current?.focus();
}

export function SupportWidget() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<FeedbackCategory>("question");
  const [message, setMessage] = useState("");
  const [rating, setRating] = useState<number | null>(null);
  const [contact, setContact] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const prefilled = useRef(false);
  const fab = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  // Mở từ điểm mở trên trang (SupportEntry, trang ẩn nút nổi): đóng thì trả con trỏ về đúng nút đã bấm
  const opener = useRef<HTMLElement | null>(null);
  const ids = useId();

  useEffect(() => {
    const onOpen = () => { opener.current = document.activeElement as HTMLElement | null; setOpen(true); };
    window.addEventListener(SUPPORT_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(SUPPORT_OPEN_EVENT, onOpen);
  }, []);
  const refocus = () => refocusAfterClose(opener, fab);

  // Lần mở đầu: điền sẵn email của tài khoản (chơi thử và admin trong .env không có email thì để trống)
  useEffect(() => {
    if (!open || prefilled.current) return;
    prefilled.current = true;
    const ctrl = new AbortController();
    getSession(ctrl.signal).then((s) => {
      if (s.email) setContact((c) => c || s.email || "");
    }).catch(() => {});
    return () => ctrl.abort();
  }, [open]);

  // Esc đóng hộp, đưa con trỏ về nút; mở thì đặt con trỏ vào loại đang chọn
  useEffect(() => {
    if (!open) return;
    panel.current?.querySelector<HTMLElement>("[aria-checked='true']")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setOpen(false); refocusAfterClose(opener, fab); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Gửi xong: cảm ơn 3 giây rồi đóng, xóa nội dung để lần sau bắt đầu lại
  useEffect(() => {
    if (!sent) return;
    const t = setTimeout(() => {
      setOpen(false);
      setSent(false);
      setMessage("");
      setRating(null);
    }, CLOSE_AFTER_MS);
    return () => clearTimeout(t);
  }, [sent]);

  if (isBarePage(pathname)) return null;

  const current = FEEDBACK_CATEGORIES.find((c) => c.id === category) ?? FEEDBACK_CATEGORIES[0];
  const length = message.trim().length;
  const ready = length >= FEEDBACK_MIN && !busy;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      const theme = document.documentElement.dataset.theme ?? "";
      await sendFeedback({
        category, message: message.trim(), rating, contact: contact.trim() || null, page: pathname,
        screen: `${window.innerWidth}x${window.innerHeight}${theme ? ` · ${theme}` : ""}`,
      });
      setSent(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không gửi được, thử lại sau.");
    } finally {
      setBusy(false);
    }
  }

  const close = () => { setOpen(false); refocus(); };
  // Ẩn nút: đóng hộp rồi ẩn; bật lại ở Cài đặt > Hỗ trợ
  const hide = () => { setOpen(false); setSupportHidden(true); };
  const field = "w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-white placeholder:text-white/40 focus:border-brand/60 focus:outline-none";

  return (
    <>
      {open && (
        <div ref={panel} role="dialog" aria-labelledby={`${ids}-h`} aria-describedby={`${ids}-d`}
          className={cx("fixed right-6 bottom-[5.5rem] z-40 flex max-h-[calc(100dvh-7.5rem)] w-[360px] max-w-[calc(100vw-2rem)] flex-col overflow-y-auto",
            "rounded-2xl border border-brand/30 bg-brand-bg/95 text-white shadow-2xl shadow-black/50 backdrop-blur-xl max-sm:right-4",
            "[body:has([data-floating-bottom])_&]:bottom-36 [body:has([data-support-docked])_&]:bottom-6 max-sm:[body:has([data-support-docked])_&]:bottom-4")}>
          {sent ? (
            <div role="status" className="flex flex-col items-center gap-3 px-6 py-8 text-center">
              <MamMascot size="lg" animate />
              <p className="m-0 text-base font-bold">Cảm ơn bạn!</p>
              <p className="m-0 text-sm leading-relaxed text-white/75">Paper2Pro đã ghi nhận và sẽ phản hồi sớm nhất nhé.</p>
            </div>
          ) : (
            <form onSubmit={submit} className="flex flex-col gap-4 p-4">
              <div className="flex items-start gap-3">
                <MascotAvatar className="size-11" />
                <div className="min-w-0 flex-1">
                  <h2 id={`${ids}-h`} className="m-0 text-base font-bold">Paper2Pro Lắng Nghe</h2>
                  <p id={`${ids}-d`} className="m-0 text-xs leading-snug text-white/65">Gửi câu hỏi hoặc góp ý để tụi mình cải thiện mỗi ngày</p>
                </div>
                <button type="button" onClick={close} aria-label="Đóng"
                  className="-mt-1 -mr-1 grid size-9 flex-none cursor-pointer place-items-center rounded-full text-white/60 hover:bg-white/10 hover:text-white">
                  <X aria-hidden="true" className="size-5" />
                </button>
              </div>

              <div role="radiogroup" aria-label="Loại góp ý" className="flex flex-col gap-1.5">
                {FEEDBACK_CATEGORIES.map((c) => (
                  <button key={c.id} type="button" role="radio" aria-checked={c.id === category} onClick={() => setCategory(c.id)}
                    className={cx("flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border px-3 text-left text-sm transition-colors",
                      c.id === category ? "border-brand bg-brand/15 font-semibold text-white" : "border-white/10 text-white/75 hover:border-white/25")}>
                    <span aria-hidden="true">{c.icon}</span>{c.label}
                  </button>
                ))}
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-white/80">Nội dung chi tiết <span className="text-brand-light">*</span></span>
                <textarea value={message} onChange={(e) => setMessage(e.target.value)} required rows={4}
                  maxLength={FEEDBACK_MAX} placeholder={current.placeholder} className={cx(field, "resize-none py-2 leading-relaxed")} />
                <span className="self-end text-[11px] text-white/45 tabular-nums">{fmtInt(message.length)}/{fmtInt(FEEDBACK_MAX)}</span>
              </label>

              <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
                <legend className="mb-1.5 p-0 text-xs font-semibold text-white/80">Trải nghiệm của bạn <span className="font-normal text-white/50">(tùy chọn)</span></legend>
                <div className="flex justify-between gap-1">
                  {FEEDBACK_RATINGS.map((r) => (
                    <button key={r.value} type="button" aria-pressed={rating === r.value} aria-label={r.label} title={r.label}
                      onClick={() => setRating((x) => (x === r.value ? null : r.value))}
                      className={cx("grid size-11 cursor-pointer place-items-center rounded-xl border text-xl transition",
                        rating === r.value ? "scale-110 border-brand bg-brand/15" : "border-transparent opacity-60 grayscale hover:opacity-100 hover:grayscale-0")}>
                      <span aria-hidden="true">{r.icon}</span>
                    </button>
                  ))}
                </div>
              </fieldset>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-white/80">Email nhận phản hồi <span className="font-normal text-white/50">(tùy chọn)</span></span>
                <input type="text" inputMode="email" autoComplete="email" value={contact} maxLength={FEEDBACK_CONTACT_MAX}
                  onChange={(e) => setContact(e.target.value)} placeholder="ban@email.com" className={cx(field, "h-10")} />
              </label>

              <p className="m-0 text-[11px] leading-snug text-white/45">Kèm theo trang đang mở và thông tin trình duyệt để tụi mình kiểm tra lỗi nhanh hơn.</p>
              {error && <p role="alert" className="m-0 text-xs text-neg">{error}</p>}
              <button type="submit" disabled={!ready} aria-disabled={!ready}
                className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-brand text-sm font-semibold text-brand-on transition-colors hover:bg-brand-light disabled:cursor-not-allowed disabled:opacity-50">
                {busy && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
                {busy ? "Đang gửi…" : "Gửi góp ý"}
              </button>
              <button type="button" onClick={hide}
                className="flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl text-xs text-white/55 transition-colors hover:bg-white/5 hover:text-white">
                <EyeOff aria-hidden="true" className="size-3.5" />
                Ẩn nút này (bật lại trong Cài đặt)
              </button>
            </form>
          )}
        </div>
      )}

      {/* Cố định góc dưới phải (bottom-6 right-6). z-40: hộp thoại và bottom sheet (z-50) che lên nút; có thông báo nổi cùng góc thì dịch lên trên */}
      <div className="support-fab group/fab fixed right-6 bottom-6 z-40 transition-[bottom] max-sm:right-4 max-sm:bottom-4 [body:has([data-floating-bottom])_&]:bottom-20">
        <button ref={fab} type="button" onClick={() => (open ? close() : setOpen(true))} aria-expanded={open}
          aria-label="Góp ý & Hỏi đáp"
          className="group relative grid size-14 cursor-pointer place-items-center rounded-full border border-brand/40 bg-brand-bg/90 shadow-lg shadow-black/40 backdrop-blur-md transition-colors hover:bg-brand-bg max-sm:size-12">
          {open ? <X aria-hidden="true" className="size-6 text-brand-light" /> : (
            <span aria-hidden="true" className="grid size-full place-items-end justify-center overflow-hidden rounded-full"><MamMascot size="xs" className="scale-[1.35] origin-bottom" /></span>
          )}
          <span aria-hidden="true"
            className="pointer-events-none absolute right-full mr-3 rounded-lg border border-brand/30 bg-brand-bg px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-brand-light opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 max-sm:hidden">
            Góp ý &amp; Hỏi đáp
          </span>
        </button>
        {/* Nút ẩn ngay trên nút Paper2Pro: hiện khi rê chuột hoặc focus vào cụm nút, màn cảm ứng luôn hiện; bật lại ở Cài đặt */}
        {!open && (
          <button type="button" onClick={hide} aria-label="Ẩn nút Paper2Pro Lắng Nghe" title="Ẩn nút này (bật lại trong Cài đặt)"
            className="absolute -top-1.5 -right-1.5 grid size-6 cursor-pointer place-items-center rounded-full border border-line-strong bg-raised text-muted opacity-0 shadow-md transition-opacity group-hover/fab:opacity-100 group-focus-within/fab:opacity-100 hover:text-fg pointer-coarse:opacity-100 focus-visible:outline-2 focus-visible:outline-pos">
            <X aria-hidden="true" className="size-3.5" />
          </button>
        )}
      </div>
    </>
  );
}
