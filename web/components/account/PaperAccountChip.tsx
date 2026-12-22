"use client";

// Ô tài khoản ở thanh trên cùng (layout/TopNav.tsx, 22/12/2026): tổng tài sản và % lãi lỗ của tài khoản giả lập đang xem.
// Bấm mở bảng: sức mua, lãi lỗ, đổi tài khoản (Tập luyện, các giải), ẩn số tiền; tab Thật mở hộp Chuyển sang tài khoản thật
// (#87, chỉ có khi máy chủ mở link giới thiệu cho người dùng). Số liệu lấy từ /api/paper qua lib/paperSummary.ts, giao diện
// không tự tính. Màn hẹp là bảng từ dưới lên như chuông và thẻ tài khoản.
import { ArrowUpRight, Check, ChevronDown, Eye, EyeOff, RotateCw, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { pnlTone } from "@/components/paper/labels";
import { usePaperAccount, usePickPaperAccount } from "@/components/paper/PaperAccount";
import { OpenRealAccountModal } from "@/components/referral/OpenRealAccountModal";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { getPaper, NOTIFICATIONS_CHANGED_EVENT, sharedPaperAccounts } from "@/lib/api";
import { fmtMoney, fmtPct2, fmtPnl } from "@/lib/format";
import { isPaperPage, PAPER_ASSETS_HREF, PAPER_HREF, paperHref } from "@/lib/market";
import { paperAge } from "@/lib/paperSummary";
import { useReferralPartners } from "@/lib/referral";
import type { PaperAccountOption } from "@/lib/types";
import { setHideBalance, useHideBalance, usePaperSummary } from "@/lib/usePaperSummary";

const REFRESH_MS = 60_000;
const MASK = "••••••";
/** Màu lãi lỗ trên nền thanh điều hướng: đậm nhạt riêng để đủ tương phản (token nav-pos, nav-neg, nav-ref). */
const barTone = (x: number | null) => (x == null ? "text-fg-2" : x > 0 ? "text-nav-pos" : x < 0 ? "text-nav-neg" : "text-nav-ref");
const accountName = (o: Pick<PaperAccountOption, "name" | "kind">) => (o.kind === "league" ? `Nhóm · ${o.name}` : o.name);

/** Tải tài khoản đang xem: lần đầu, khi vừa đặt, sửa, hủy lệnh, và mỗi phút khi giá đang chạy trong phiên. */
function useLoadPaper(account: string | null, live: boolean) {
  const [failed, setFailed] = useState(false);
  const load = useCallback(
    () => getPaper(undefined, account).then(() => setFailed(false)).catch(() => setFailed(true)),
    [account],
  );
  useEffect(() => {
    // Trang Đặt lệnh, Tài sản vừa tải thì dùng luôn bản đó
    const refresh = () => { if (document.visibilityState === "visible" && paperAge(account) >= REFRESH_MS) void load(); };
    const force = () => { void load(); };
    refresh();
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, force);
    document.addEventListener("visibilitychange", refresh);
    const id = live ? window.setInterval(refresh, REFRESH_MS) : null;
    return () => {
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, force);
      document.removeEventListener("visibilitychange", refresh);
      if (id != null) window.clearInterval(id);
    };
  }, [account, live, load]);
  return { failed, load };
}

/** `member`: thành viên (không phải chơi thử), mới có tab Thật và danh sách giải. */
export function PaperAccountChip({ member }: { member: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const param = usePaperAccount();
  const inPaper = isPaperPage(pathname);
  const account = inPaper ? param : null;   // ngoài Đầu tư giả lập luôn là tài khoản Tập luyện
  const pick = usePickPaperAccount();
  const data = usePaperSummary(account);
  const { failed, load } = useLoadPaper(account, data?.live_prices === true);
  const hide = useHideBalance();
  const partners = useReferralPartners(member);
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;   // đổi trang thì tự đóng
  const [real, setReal] = useState(false);
  const [modal, setModal] = useState(false);
  const [options, setOptions] = useState<PaperAccountOption[] | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const close = useCallback(() => setOpenOn(null), []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { close(); button.current?.focus(); } };
    const onDown = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) close(); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open, close]);
  // Danh sách giải đang tham gia: hỏi mỗi lần mở bảng (vừa vào giải mới thì có ngay); lỗi thì chỉ còn tài khoản đang xem
  useEffect(() => {
    if (!open || !member) return;
    let alive = true;
    sharedPaperAccounts().then((r) => { if (alive) setOptions(r.accounts); }).catch(() => {});
    return () => { alive = false; };
  }, [open, member]);

  const money = (v: number | null | undefined, signed = false) => (hide && v != null ? MASK : fmtMoney(v, signed));
  const pnl = (v: number | null, pct: number | null) => (hide && v != null ? `${MASK} (${fmtPct2(pct)})` : fmtPnl(v, pct));
  const name = data?.contest ? accountName(data.contest) : account ? "Tài khoản giải" : "Tập luyện";
  const label = !data
    ? failed ? "Tài khoản giả lập: không tải được số dư" : "Tài khoản giả lập"
    : `Tài khoản giả lập ${name}: ${hide ? "số dư đang ẩn" : `tổng tài sản ${fmtMoney(data.total)}`}, lãi lỗ ${fmtPct2(data.pnl_pct)}`;
  const choose = (code: string | null) => {
    close();
    if (code === account) return;
    if (inPaper) pick(code); else router.push(paperHref(PAPER_ASSETS_HREF, code));
  };
  const showReal = partners != null && real;

  return (
    <div ref={box} className="relative">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={label}
        onClick={() => { setReal(false); setOpenOn(open ? null : pathname); }}
        className="flex h-12 cursor-pointer items-center gap-2.5 rounded-lg border-0 bg-transparent px-1.5 text-left text-fg outline-none transition-colors duration-150 hover:bg-nav-chip-hover focus-visible:ring-2 focus-visible:ring-fg/70 aria-expanded:bg-nav-chip-hover sm:px-3"
      >
        <span className="flex min-w-[6.5rem] flex-col gap-0.5 lg:min-w-[9.25rem]">
          <span className="max-w-[7rem] truncate text-xs leading-4 text-fg-2 lg:max-w-[11rem]">Giả lập · {name}</span>
          <span className="flex h-5 items-center gap-2 text-[13px] font-semibold whitespace-nowrap tabular-nums sm:text-sm">
            {data ? (
              <>
                <span>{money(data.total)}</span>
                <span className={cx("max-lg:hidden", barTone(data.pnl_pct))}>{fmtPct2(data.pnl_pct)}</span>
              </>
            ) : failed ? <span className="font-medium">Chưa tải được</span> : <Skeleton className="h-3.5 w-24 opacity-60" />}
          </span>
        </span>
        <ChevronDown aria-hidden="true" className={cx("size-4 flex-none text-fg-2 transition-transform duration-150 max-[359px]:hidden", open && "rotate-180")} />
      </button>

      {open && (
        <>
          <div aria-hidden="true" onClick={close} className="fixed inset-0 z-30 bg-black/60 xl:hidden" />
          <div
            id={panelId}
            data-nav-panel=""
            role="dialog"
            aria-label="Tài khoản giả lập"
            className={cx(
              "z-40 flex flex-col overscroll-contain border border-line-strong bg-surface p-4 text-sm text-fg shadow-2xl motion-safe:animate-dialog-in",
              "max-xl:fixed max-xl:inset-x-0 max-xl:bottom-0 max-xl:max-h-[85vh] max-xl:overflow-y-auto max-xl:rounded-t-2xl max-xl:pb-[max(1rem,env(safe-area-inset-bottom))]",
              "xl:absolute xl:top-full xl:right-0 xl:mt-2 xl:max-h-[calc(100dvh-8rem)] xl:w-[352px] xl:overflow-y-auto xl:rounded-xl",
            )}
          >
            <div className="flex items-center gap-2">
              {partners ? (
                <div role="group" aria-label="Loại tài khoản" className="flex h-10 flex-1 rounded-lg bg-sunken p-[3px] max-xl:h-11">
                  {[false, true].map((v) => (
                    <button key={String(v)} type="button" aria-pressed={real === v} onClick={() => setReal(v)}
                      className="flex-1 cursor-pointer rounded-md border-0 bg-transparent text-[13px] font-medium text-fg-2 transition-colors hover:text-fg aria-pressed:bg-raised aria-pressed:shadow-sm aria-pressed:ring-1 aria-pressed:ring-line-strong aria-pressed:font-semibold aria-pressed:text-fg">
                      {v ? "Thật" : "Giả lập"}
                    </button>
                  ))}
                </div>
              ) : <span className="flex-1 truncate font-semibold">Giả lập · {name}</span>}
              <button type="button" aria-label="Đóng bảng tài khoản giả lập" onClick={() => { close(); button.current?.focus(); }}
                className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-fg-2 hover:bg-raised xl:hidden">
                <X aria-hidden="true" className="size-5" />
              </button>
            </div>

            {showReal ? (
              <div className="flex flex-col gap-4 pt-4">
                <p className="m-0 leading-relaxed text-fg-2">
                  Giao dịch bằng tiền thật tại công ty chứng khoán đối tác. Tài khoản giả lập và lịch sử học của bạn vẫn giữ nguyên.
                </p>
                <button type="button" aria-haspopup="dialog" onClick={() => { close(); setModal(true); }}
                  className="inline-flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg border-0 bg-pos font-semibold text-on-pos transition-colors hover:bg-pos-hover">
                  Mở tài khoản thật
                  <ArrowUpRight aria-hidden="true" className="size-4" strokeWidth={2.5} />
                </button>
              </div>
            ) : (
              <>
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-[13px] text-muted">Tổng tài sản</span>
                  <button type="button" aria-pressed={hide} aria-label="Ẩn số tiền" onClick={() => setHideBalance(!hide)}
                    className="-mr-2 grid size-9 cursor-pointer place-items-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-fg max-xl:size-11">
                    {hide ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
                  </button>
                </div>
                {data ? (
                  <>
                    <p className="m-0 text-2xl leading-8 font-semibold tabular-nums">{money(data.total)}</p>
                    <p className="m-0 tabular-nums">
                      <span className={cx("font-medium", pnlTone(data.pnl_vnd))}>{pnl(data.pnl_vnd, data.pnl_pct)}</span>
                      <span className="text-xs text-muted"> so với vốn</span>
                    </p>
                    <dl className="my-3 flex flex-col border-y border-line py-1.5">
                      {[
                        { k: "Sức mua", v: money(data.available_cash) },
                        { k: "Giá trị cổ phiếu", v: money(data.stock_value) },
                        ...(data.debt > 0 ? [{ k: "Dư nợ Margin", v: money(data.debt) }] : []),
                        { k: "Lãi lỗ trong phiên", v: pnl(data.day_pnl_vnd, data.day_pnl_pct), cls: pnlTone(data.day_pnl_vnd) },
                      ].map((r) => (
                        <div key={r.k} className="flex justify-between gap-3 py-1.5">
                          <dt className="text-fg-2">{r.k}</dt>
                          <dd className={cx("m-0 font-medium tabular-nums", r.cls)}>{r.v}</dd>
                        </div>
                      ))}
                    </dl>
                    {failed && <p role="status" className="m-0 mb-3 text-xs text-notice-warn">Chưa cập nhật được, đang hiện số của lần tải trước.</p>}
                  </>
                ) : failed ? (
                  <div role="alert" className="my-3 flex flex-col items-start gap-3">
                    <p className="m-0 text-fg-2">Không tải được tài khoản giả lập. Kiểm tra kết nối rồi thử lại.</p>
                    <button type="button" onClick={() => void load()}
                      className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-line-strong px-3 font-semibold transition-colors hover:border-muted">
                      <RotateCw aria-hidden="true" className="size-4" /> Thử lại
                    </button>
                  </div>
                ) : (
                  <div aria-busy="true" aria-label="Đang tải tài khoản">
                    <Skeleton className="my-1 h-6 w-48" />
                    <Skeleton className="my-1 h-4 w-40" />
                    <div className="my-3 flex flex-col gap-4 border-y border-line py-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-4 w-full" />)}</div>
                  </div>
                )}
                {options && options.length > 0 && (
                  <ul aria-label="Đổi tài khoản" className="m-0 mb-3 flex max-h-44 list-none flex-col gap-0.5 overflow-y-auto p-0">
                    {[null, ...options].map((o) => {
                      const current = (o?.code ?? null) === account;
                      return (
                        <li key={o?.code ?? "tap-luyen"}>
                          <button type="button" aria-current={current ? "true" : undefined} onClick={() => choose(o?.code ?? null)}
                            className={cx("flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg border-0 px-2.5 py-1.5 text-left transition-colors", current ? "bg-raised" : "bg-transparent hover:bg-raised")}>
                            <span className="flex min-w-0 flex-1 flex-col">
                              <span className="truncate font-medium">{o ? accountName(o) : "Tập luyện"}</span>
                              {o && <span className="text-xs text-muted tabular-nums">{o.closed ? "Đã kết thúc, chỉ xem" : `Vốn ${fmtMoney(o.capital)}`}</span>}
                            </span>
                            {current && <Check aria-hidden="true" className="size-4 flex-none text-pos" strokeWidth={2.5} />}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <Link href={paperHref(PAPER_ASSETS_HREF, account)} onClick={close}
                    className="inline-flex h-10 items-center justify-center rounded-lg border border-line-strong font-semibold text-fg transition-colors hover:border-muted max-xl:h-11">
                    Xem tài sản
                  </Link>
                  <Link href={paperHref(PAPER_HREF, account)} onClick={close}
                    className="inline-flex h-10 items-center justify-center rounded-lg bg-pos font-semibold text-on-pos transition-colors hover:bg-pos-hover max-xl:h-11">
                    Đặt lệnh
                  </Link>
                </div>
              </>
            )}
          </div>
        </>
      )}
      {modal && partners && <OpenRealAccountModal info={partners} placement="sidebar" onClose={() => { setModal(false); button.current?.focus(); }} />}
    </div>
  );
}
