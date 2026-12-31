"use client";

// Ba nút Thông tin, Cơ bản, Wyckoff ở thanh công cụ biểu đồ Đặt lệnh và popup của chúng (docs/paper-trading.md#phân-tích-nhanh).
// Máy tính: khung nổi trong vùng biểu đồ, không chặn phiếu lệnh. Điện thoại: bảng trượt từ đáy (showModal). Chỉ gọi API khi
// mở popup vì phân tích Wyckoff tính vào số mã xem mỗi ngày của gói.
import { Activity, BarChart3, FileText, Info, LockKeyhole, UserPlus, WifiOff, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { VIEW_LIMIT } from "@/components/billing/AnalysisQuota";
import { UpgradeLink, ViewLimitText } from "@/components/billing/UpgradeLink";
import { DEMO_ONLY, DEMO_ONLY_MESSAGE } from "@/components/dashboard/DemoOnlyPanel";
import { errMessage } from "@/components/portfolio/orderFormBits";
import { cx } from "@/components/ui/Card";
import { getFundamentalQuick, getWyckoffQuick } from "@/lib/api";
import { DEMO_SYMBOL, SIGNUP_HREF, fundamentalHref, symbolHref } from "@/lib/market";
import type { FundamentalQuick, QuickKind, QuickPanel, WyckoffQuick } from "@/lib/quick";
import { QuickEmpty, QuickSkeleton, outlineBtn } from "./bits";
import { QuickFundamental } from "./QuickFundamental";
import { QuickInfo } from "./QuickInfo";
import { QuickWyckoff } from "./QuickWyckoff";

type Result = { kind: "fundamental"; data: FundamentalQuick } | { kind: "wyckoff"; data: WyckoffQuick };
type Failure = { message: string; code?: string };

const KINDS = [
  { kind: "info", short: "Thông tin", name: "Thông tin mã", action: "Thông tin mã", Icon: Info },
  { kind: "fundamental", short: "Cơ bản", name: "Phân tích cơ bản", action: "Phân tích cơ bản nhanh", Icon: BarChart3 },
  { kind: "wyckoff", short: "Wyckoff", name: "Phân tích Wyckoff", action: "Phân tích Wyckoff nhanh", Icon: Activity },
] as const;
const nameOf = (kind: QuickPanel) => KINDS.find((k) => k.kind === kind)!.name;
const CACHE_MS = 10 * 60_000;   // trang mở qua giờ đóng cửa thì lần mở sau lấy số mới

export function QuickButtons({ open, onToggle }: { open: QuickPanel | null; onToggle: (kind: QuickPanel) => void }) {
  return (
    <div role="group" aria-label="Thông tin và phân tích nhanh" className="flex flex-none gap-1.5 pr-2.5 pl-2 max-[23.75rem]:gap-1 max-[23.75rem]:px-1.5">
      {KINDS.map(({ kind, short, action, Icon }) => (
        <button key={kind} type="button" data-quick={kind} aria-haspopup="dialog" aria-expanded={open === kind} aria-label={action} title={action}
          onClick={() => onToggle(kind)}
          className={cx("flex h-7 cursor-pointer items-center gap-1.5 rounded-[7px] border px-2.5 text-xs font-semibold whitespace-nowrap transition-colors max-sm:h-9 max-sm:px-2 max-[23.75rem]:px-1.5",
            open === kind ? "border-fg bg-fg text-surface" : "border-line-strong text-fg hover:bg-raised")}>
          {/* Khung biểu đồ hẹp: bỏ biểu tượng, nhường chỗ cho khoảng thời gian và các nút EMA, Trần / TC / Sàn */}
          <Icon aria-hidden="true" className="hidden size-3.5 @min-[680px]/tools:block" />
          {short}
        </button>
      ))}
    </div>
  );
}

const fetchQuick = (kind: QuickKind, symbol: string, signal: AbortSignal): Promise<Result> =>
  kind === "wyckoff" ? getWyckoffQuick(symbol, signal).then((data) => ({ kind, data })) : getFundamentalQuick(symbol, signal).then((data) => ({ kind, data }));

function Body({ kind, symbol, result, failure, trial, onRetry, onSwitch }: {
  kind: QuickKind; symbol: string; result: Result | null; failure: Failure | null; trial: boolean; onRetry: () => void; onSwitch: (kind: QuickKind) => void;
}) {
  if (trial) {
    return <QuickEmpty icon={<UserPlus />} title="Đăng ký để xem phân tích" text={`${nameOf(kind)} của ${symbol} dành cho tài khoản đã đăng ký, miễn phí. Danh mục chơi thử được giữ lại.`}
      action={<Link href={SIGNUP_HREF} className={outlineBtn}>Đăng ký miễn phí</Link>} />;
  }
  if (failure?.code === DEMO_ONLY) {
    return <QuickEmpty icon={<LockKeyhole />} title={`Chưa mở phân tích ${symbol}`} text={DEMO_ONLY_MESSAGE}
      action={<Link href={kind === "wyckoff" ? symbolHref(DEMO_SYMBOL) : fundamentalHref(DEMO_SYMBOL)} className={outlineBtn}>Xem thử với mã {DEMO_SYMBOL}</Link>} />;
  }
  if (failure?.code === VIEW_LIMIT) {
    return <QuickEmpty icon={<LockKeyhole />} title={`Chưa xem được ${symbol} hôm nay`} text={<ViewLimitText message={failure.message} />} action={<UpgradeLink />} />;
  }
  if (failure) {
    return <QuickEmpty alert icon={<WifiOff />} title="Không tải được phân tích" text={failure.message} action={<button type="button" onClick={onRetry} className={outlineBtn}>Thử lại</button>} />;
  }
  if (!result) return <QuickSkeleton />;
  if (result.kind === "wyckoff") return <QuickWyckoff d={result.data} />;
  const d = result.data;
  if (d.status === "ok") return <QuickFundamental d={d} />;
  const other = <button type="button" onClick={() => onSwitch("wyckoff")} className={outlineBtn}>Xem Wyckoff</button>;
  if (d.status === "missing") return <QuickEmpty icon={<FileText />} title={`${symbol} chưa có báo cáo tài chính`} text="Số liệu được cập nhật sau mỗi mùa báo cáo. Trong lúc chờ, bạn có thể xem phân tích Wyckoff của mã này." action={other} />;
  const what = d.template === "TCTD" ? "ngân hàng" : d.template === "CTCK" ? "công ty chứng khoán" : "doanh nghiệp bảo hiểm";
  return <QuickEmpty icon={<FileText />} title={`Chưa hỗ trợ ${what}`} text={`${symbol} lập báo cáo theo mẫu riêng của ${what} nên chưa tính được các chỉ số này.`} action={other} />;
}

/** `kind` không null thì popup mở. Đặt trong vùng biểu đồ (`relative`); `anchor` là khung biểu đồ cao nhất popup được chạm tới. */
export function QuickAnalysis({ kind, symbol, trial, live, anchor, onClose, onSwitch }: {
  kind: QuickPanel; symbol: string; trial: boolean; /** Có luồng giá trực tiếp, cho popup Thông tin */ live: boolean; anchor: RefObject<HTMLElement | null>; onClose: () => void; onSwitch: (kind: QuickKind) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const cache = useRef(new Map<string, { at: number; result: Result }>());
  const [state, setState] = useState<{ key: string; result: Result | null; failure: Failure | null } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const key = `${kind}|${symbol}`;
  const now = state?.key === key ? state : null;

  // Hạng có giới hạn số mã mỗi ngày : đổi mã thì đóng, không tự trừ lượt của mã mới
  const metered = state?.result?.kind === "wyckoff" && state.result.data.metered && kind === "wyckoff" && state.result.data.symbol !== symbol;
  useEffect(() => {
    if (trial || kind === "info") return;   // Thông tin tự tải, xem được cả khi chơi thử
    if (metered) { onClose(); return; }
    const hit = cache.current.get(key);
    const ctl = new AbortController();
    const load = hit && Date.now() - hit.at < CACHE_MS ? Promise.resolve(hit.result) : fetchQuick(kind, symbol, ctl.signal).then((result) => {
      cache.current.set(key, { at: Date.now(), result });
      return result;
    });
    load.then((result) => { if (!ctl.signal.aborted) setState({ key, result, failure: null }); })
      .catch((err: unknown) => { if (!ctl.signal.aborted) setState({ key, result: null, failure: errMessage(err, "Kiểm tra kết nối mạng rồi thử lại. Phiếu lệnh của bạn vẫn giữ nguyên.") }); });
    return () => ctl.abort();
  }, [key, kind, symbol, trial, attempt, metered, onClose]);

  // Mở một lần khi gắn vào cây; điện thoại mở kiểu modal (bẫy focus, nền tối), máy tính để phiếu lệnh vẫn bấm được
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (window.matchMedia("(width < 40rem)").matches) d.showModal(); else d.show();
    return () => { if (d.open) d.close(); };
  }, []);

  const onKey = useCallback((e: KeyboardEvent) => {
    if (e.key !== "Escape" || e.defaultPrevented || document.querySelector("dialog:modal")) return;   // hộp khác hoặc bảng điện thoại tự đóng
    e.preventDefault();
    onClose();
  }, [onClose]);
  useEffect(() => {
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onKey]);

  // Màn thấp: đẩy popup lên cho vừa cửa sổ, tối đa tới đầu khung biểu đồ, còn thiếu thì cuộn bên trong
  useLayoutEffect(() => {
    const d = ref.current;
    const host = d?.parentElement;
    if (!d || !host) return;
    const place = () => {
      if (d.matches(":modal")) { d.style.top = d.style.maxHeight = ""; return; }
      const base = host.getBoundingClientRect().top;
      const lowest = window.innerHeight - 12;
      const ceil = Math.max(8, anchor.current?.getBoundingClientRect().top ?? 8);
      const want = base + 44;
      // Thông tin mã luôn nằm dưới hàng nút (thiếu chỗ thì cuộn), mở Cách đọc số liệu không làm khung nhảy
      const top = kind === "info" ? want : Math.min(want, Math.max(ceil, lowest - d.scrollHeight - 2));
      d.style.top = `${top - base}px`;
      d.style.maxHeight = `${Math.max(320, lowest - top)}px`;
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(host);
    for (const c of d.children) ro.observe(c);
    window.addEventListener("resize", place);
    return () => { ro.disconnect(); window.removeEventListener("resize", place); };
  }, [anchor, kind]);

  return (
    <dialog ref={ref} aria-label={`${nameOf(kind)} ${symbol}`} onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === e.currentTarget && e.currentTarget.matches(":modal")) onClose(); }}
      className={cx("quick-pop z-30 m-0 max-w-[calc(100%-16px)] overflow-y-auto overscroll-contain rounded-2xl border border-line-strong bg-surface p-0 text-fg shadow-2xl", kind === "info" ? "scroll-thin w-[556px]" : "w-[400px]")}>
      {kind === "info" ? <QuickInfo symbol={symbol} live={live} onClose={onClose} /> : <div>
        <div className="flex h-11 items-center gap-2 pr-1.5 pl-[18px] text-[13px] text-muted">
          <span className="min-w-0 truncate"><b className="font-semibold text-fg">{symbol}</b> · {nameOf(kind)}</span>
          <button type="button" aria-label="Đóng" onClick={onClose} className="ml-auto grid size-9 flex-none cursor-pointer place-items-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-fg max-sm:size-11">
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
        <Body kind={kind} symbol={symbol} result={now?.result ?? null} failure={now?.failure ?? null} trial={trial} onSwitch={onSwitch}
          onRetry={() => { setState(null); setAttempt((x) => x + 1); }} />
      </div>}
    </dialog>
  );
}
