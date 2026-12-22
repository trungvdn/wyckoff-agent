"use client";

// Thanh điều hướng trên cùng, kiểu Client Portal của IBKR (05/12/2026; bỏ dock trái, lib/dock.ts luôn "top"). Ba vùng:
// logo; menu chính chỉ có chữ (nhóm Tổng quan, Đầu tư, Phân tích, Kiến thức ngăn bằng vạch mảnh, mục thiếu chỗ vào "Thêm"
// theo `priority` của navItems.ts), mục có mục con xổ bảng menu con khi rê chuột hoặc focus bàn phím; vùng tiện ích (tìm,
// số dư tài khoản giả lập, thông báo, tài khoản, nút chính Đặt lệnh). Dưới 768px menu chính thành ngăn kéo mở bằng nút ☰ ở mép
// phải. Mục đang chọn tính từ đường dẫn (navItems.ts), không theo lần bấm.
import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type FocusEvent, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Paper2ProLogo } from "@/components/common/Paper2ProLogo";
import { LockIcon } from "@/components/billing/PlanRequired";
import { cx } from "@/components/ui/Card";
import { HoverTip } from "@/components/ui/HoverTip";
import { statusNote, type NavGroup, type NavItem, type NavSubItem } from "./navItems";

const ICON_SIZE = 16;

/** Chữ mục menu chính theo IBKR: sans hệ thống, 14px, đậm 500, không giãn chữ, không in hoa. */
const NAV_TEXT = "font-[family-name:var(--font-nav),-apple-system,BlinkMacSystemFont,'Segoe_UI',sans-serif] text-[15px] font-medium tracking-normal normal-case transition-colors duration-150";

/** Nội dung một mục trên thanh: chỉ chữ như IBKR, dấu khóa hoặc chấm "Sắp ra mắt", mũi tên khi có menu con. Dùng cho mục
 *  thật và bản đo bề ngang. */
function ItemBody({ item }: { item: NavItem }) {
  return (
    <>
      <span className="relative">
        {item.label}
        {item.status === "plan-soon" && <span aria-hidden="true" className="absolute -top-0.5 -right-2 size-1.5 rounded-full bg-soon" />}
      </span>
      {item.status === "plan" && <LockIcon size={10} />}
    </>
  );
}

/** Chia mục con làm hai cột khi hơn 5 mục (cột đầu lấy nửa trên). */
function splitColumns(items: NavSubItem[]): NavSubItem[][] {
  if (items.length <= 5) return [items];
  const n = Math.ceil(items.length / 2);
  return [items.slice(0, n), items.slice(n)];
}

function itemClass(item: NavItem) {
  return cx(
    NAV_TEXT,
    "group relative flex h-16 shrink-0 items-center gap-1 px-4 whitespace-nowrap outline-none",
    "focus-visible:ring-2 focus-visible:ring-pos/60 focus-visible:ring-inset",
    item.status === "soon"
      ? "cursor-not-allowed font-medium text-fg-2 opacity-70"
      : item.active
        ? "font-semibold text-fg after:absolute after:inset-x-5 after:bottom-0 after:h-[3px] after:bg-fg"
        : "text-fg hover:bg-surface/20",
  );
}

/** Mục trên thanh: link, hoặc ô xám không bấm được khi mục chưa mở cho tài khoản này. */
function BarItem({ item }: { item: NavItem }) {
  const note = statusNote(item.status);
  if (item.status === "soon") {
    return (
      <span role="link" aria-disabled="true" tabIndex={0} className={itemClass(item)}>
        <ItemBody item={item} />
        <span className="sr-only">(sắp ra mắt)</span>
        <HoverTip><span className="text-soon">Sắp ra mắt</span></HoverTip>
      </span>
    );
  }
  return (
    <Link href={item.href} aria-current={item.active ? "page" : undefined} className={itemClass(item)}>
      <ItemBody item={item} />
      {/* Tên trợ năng như menu cũ: "Lọc cổ phiếu (cần gói dịch vụ)" */}
      {note && <span className="sr-only">({item.status === "plan" ? "cần gói dịch vụ" : note})</span>}
      {note && <HoverTip>{item.label} · <span className={item.status === "plan" ? "text-muted" : "text-soon"}>{note}</span></HoverTip>}
    </Link>
  );
}

const GAP = 0;   // các mục sát nhau, khoảng cách nằm trong padding của mục

/** Menu chính kiểu "priority+": đo bề ngang từng mục bằng một bản sao ẩn, giữ các mục `priority` nhỏ trước, phần còn lại
 *  vào nút Thêm. Thứ tự hiện vẫn theo nhóm. Trước lần đo đầu (vẽ phía server) hàng hiện đủ mục và cắt phần tràn. */
function PriorityNav({ groups }: { groups: NavGroup[] }) {
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const [hidden, setHidden] = useState<ReadonlySet<string> | null>(null);
  const all = groups.flatMap((g) => g.items);
  const navKey = all.map((i) => `${i.id}:${i.status}:${i.active ? 1 : 0}`).join(",");

  useLayoutEffect(() => {
    const nav = navRef.current;
    const meas = measureRef.current;
    if (!nav || !meas) return;
    const compute = () => {
      const avail = nav.clientWidth;
      if (avail === 0) return;   // thanh đang ẩn (dock trái): giữ nguyên
      const widths = new Map<string, number>();
      meas.querySelectorAll<HTMLElement>("[data-measure-id]").forEach((el) => widths.set(el.dataset.measureId ?? "", el.offsetWidth));
      const moreW = meas.querySelector<HTMLElement>("[data-measure-more]")?.offsetWidth ?? 0;
      const divW = 0;   // không còn vạch ngăn nhóm
      const total = (keep: ReadonlySet<string>) => {
        let w = 0;
        let parts = 0;
        for (const g of groups) {
          const shown = g.items.filter((i) => keep.has(i.id));
          if (!shown.length) continue;
          if (parts) { w += divW; parts++; }
          for (const i of shown) { w += widths.get(i.id) ?? 0; parts++; }
        }
        if (keep.size < all.length) { w += moreW; parts++; }
        return w + Math.max(0, parts - 1) * GAP;
      };
      let keep = new Set(all.map((i) => i.id));
      if (total(keep) > avail) {
        keep = new Set();
        const order = all.map((item, idx) => ({ item, idx })).sort((a, b) => a.item.priority - b.item.priority || a.idx - b.idx);
        for (const { item } of order) {
          const next = new Set(keep).add(item.id);
          if (total(next) > avail) break;
          keep = next;
        }
      }
      const next = new Set(all.filter((i) => !keep.has(i.id)).map((i) => i.id));
      setHidden((prev) => (prev && prev.size === next.size && [...next].every((id) => prev.has(id)) ? prev : next));
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(nav);
    ro.observe(meas);
    void document.fonts?.ready.then(compute);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navKey]);

  const isShown = (i: NavItem) => !hidden?.has(i.id);
  const overflow = groups.map((g) => ({ ...g, items: g.items.filter((i) => !isShown(i)) })).filter((g) => g.items.length);
  const overflowActive = overflow.some((g) => g.items.some((i) => i.active));
  const visibleGroups = groups.filter((g) => g.items.some(isShown));
  const drop = useDropdown(navRef, pathname);
  const dropItem = drop.open ? all.find((i) => i.id === drop.open?.id) : undefined;
  // Đo bề ngang thật của bảng xổ (1 hoặc 2 cột, nhãn dài) để không tràn ra mép phải thanh
  const panelRef = useRef<HTMLDivElement>(null);
  const [shift, setShift] = useState(0);
  useLayoutEffect(() => {
    const panel = panelRef.current;
    const nav = navRef.current;
    if (!drop.open || !panel || !nav) { setShift(0); return; }
    setShift(Math.max(0, Math.min(drop.open.x, drop.open.x + panel.offsetWidth - nav.clientWidth)));
  }, [drop.open, dropItem]);

  return (
    <nav ref={navRef} aria-label="Trang" onMouseLeave={drop.leave} onBlur={drop.blur} onKeyDown={drop.key} className="relative flex h-full min-w-0 flex-1 basis-0 items-center">
      <ul className="m-0 flex h-full min-w-0 list-none items-center overflow-hidden p-0">
        {visibleGroups.map((g) => (
          <Fragment key={g.id}>
            {g.items.filter(isShown).map((item) => {
              const hasDrop = !!item.sub && item.status !== "soon";
              return (
                <li
                  key={item.id}
                  className="group/top flex"
                  data-open={hasDrop && drop.open?.id === item.id ? "" : undefined}
                  onMouseEnter={hasDrop ? (e) => drop.show(item.id, e.currentTarget) : drop.leaveNow}
                  onFocus={hasDrop ? (e) => drop.show(item.id, e.currentTarget) : undefined}
                >
                  <BarItem item={item} />
                </li>
              );
            })}
          </Fragment>
        ))}
      </ul>
      {overflow.length > 0 && <MoreMenu groups={overflow} active={overflowActive} />}
      {/* Menu con xổ dưới mục (kiểu IBKR): vạch xanh trên đỉnh, mũi tên hướng lên dưới mục đang mở, mục chia hai cột khi nhiều */}
      {drop.open && dropItem?.sub && (
        <div
          ref={panelRef}
          role="group"
          aria-label={dropItem.sub.label}
          onMouseEnter={drop.keep}
          className="absolute top-[calc(100%-8px)] z-50 flex flex-col rounded-b-md border-t-[3px] border-t-pos bg-raised shadow-2xl shadow-black/50 transition duration-150 starting:-translate-y-1 starting:opacity-0"
          style={{ left: drop.open.x - shift }}
        >
          <span aria-hidden="true" className="absolute -top-[11px] size-0 border-x-[8px] border-b-[8px] border-x-transparent border-b-pos" style={{ left: Math.max(drop.open.w / 2 - 8 + shift, 12) }} />
          <div className="flex gap-x-12 px-8 py-6">
            {splitColumns(dropItem.sub.items).map((col, ci) => (
              <div key={ci} className="flex min-w-[190px] flex-col">
                {col.map((s) => (
                  <Fragment key={s.href}>
                    <Link
                      href={s.href}
                      onClick={(e) => { s.onClick?.(e); drop.close(); }}
                      aria-current={s.active ? "page" : undefined}
                      className={cx(
                        NAV_TEXT,
                        "flex h-[37px] items-center whitespace-nowrap outline-none focus-visible:text-pos",
                        s.active ? "text-pos" : "text-fg hover:text-pos",
                      )}
                    >
                      {s.label}
                    </Link>
                    {s.sepAfter && <span aria-hidden="true" className="my-2 h-px w-12 bg-line-strong" />}
                  </Fragment>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
      {/* Bản đo: đủ mục, vạch ngăn và nút Thêm, không nhìn thấy, không bấm được */}
      <div aria-hidden="true" inert className="pointer-events-none invisible absolute top-0 left-0 h-0 w-0 overflow-hidden">
        <div ref={measureRef} className="flex w-max items-center">
          {all.map((item) => <span key={item.id} data-measure-id={item.id} className={itemClass(item)}><ItemBody item={item} /></span>)}
          <span data-measure-more="" className={moreClass(false)}>Thêm</span>
        </div>
      </div>
    </nav>
  );
}

/** Trạng thái menu xổ của thanh: mở khi rê chuột hoặc focus vào mục có mục con, đóng sau 150ms khi chuột rời thanh và
 *  bảng (đủ thời gian lướt từ mục xuống bảng), khi focus ra ngoài, nhấn Esc hoặc đổi trang. `x`: mép trái bảng, giữ trong
 *  bề ngang của thanh. */
function useDropdown(navRef: RefObject<HTMLElement | null>, pathname: string) {
  const [state, setState] = useState<{ id: string; x: number; w: number; path: string } | null>(null);
  const timer = useRef<number | null>(null);
  const cancel = () => { if (timer.current != null) { window.clearTimeout(timer.current); timer.current = null; } };
  const close = useCallback(() => { cancel(); setState(null); }, []);
  const open = state && state.path === pathname ? state : null;   // đổi trang thì tự đóng
  return {
    open,
    close,
    show(id: string, li: HTMLElement) {
      cancel();
      const navW = navRef.current?.clientWidth ?? 0;
      const x = Math.max(0, Math.min(li.offsetLeft, navW - 224));
      setState({ id, x, w: li.offsetWidth + (li.offsetLeft - x), path: pathname });
    },
    keep: cancel,
    leave() { cancel(); timer.current = window.setTimeout(() => setState(null), 150); },
    leaveNow: close,
    blur(e: FocusEvent<HTMLElement>) {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) close();
    },
    key(e: ReactKeyboardEvent<HTMLElement>) {
      if (e.key === "Escape" && open) close();
    },
  };
}

function moreClass(active: boolean) {
  return cx(
    NAV_TEXT,
    "group relative flex h-16 shrink-0 cursor-pointer items-center gap-1 border-0 bg-transparent px-4 whitespace-nowrap outline-none",
    "focus-visible:ring-2 focus-visible:ring-pos/60 focus-visible:ring-inset aria-expanded:text-fg",
    active ? "font-semibold text-fg after:absolute after:inset-x-5 after:bottom-0 after:h-[3px] after:bg-fg" : "text-fg hover:bg-surface/20",
  );
}

/** Đóng khi bấm ra ngoài hoặc nhấn Esc (trả focus về nút mở). */
function useDismiss(open: boolean, close: () => void, box: RefObject<HTMLElement | null>, button: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { close(); button.current?.focus(); }
    };
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) close();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open, close, box, button]);
}

/** Nút Thêm: các mục không đủ chỗ trên thanh, chia theo nhóm. Mục đang chọn nằm trong này thì nút tô màu mục đang chọn. */
function MoreMenu({ groups, active }: { groups: NavGroup[]; active: boolean }) {
  const pathname = usePathname();
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;   // đổi trang thì tự đóng
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const close = useCallback(() => setOpenOn(null), []);
  useDismiss(open, close, box, button);
  return (
    <div ref={box} className="relative flex shrink-0">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpenOn(open ? null : pathname)}
        className={moreClass(active)}
      >
        Thêm
      </button>
      {open && (
        <div
          id={panelId}
          className="absolute top-full right-0 z-50 flex w-60 flex-col gap-1 border border-t-2 border-line-strong border-t-pos bg-surface p-1.5 shadow-2xl shadow-black/40 transition duration-150 starting:-translate-y-1 starting:opacity-0"
        >
          {groups.map((g) => (
            <div key={g.id} className="flex flex-col">
              <span className="px-2.5 pt-1.5 pb-1 text-2xs font-semibold tracking-wider text-faint uppercase">{g.label}</span>
              {g.items.map((item) => <PanelItem key={item.id} item={item} />)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Mục trong hộp Thêm và ngăn kéo: icon, nhãn, trạng thái; mục đang chọn có nền xanh nhạt và vạch trái. */
function PanelItem({ item, large = false }: { item: NavItem; large?: boolean }) {
  const Icon = item.icon;
  const note = statusNote(item.status);
  const cls = cx(
    "relative flex items-center gap-3 rounded-lg px-2.5 text-sm whitespace-nowrap outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-pos/60",
    large ? "h-11" : "h-9",
    item.status === "soon"
      ? "cursor-not-allowed font-medium text-faint"
      : item.active
        ? "bg-pos-soft font-semibold text-pos-hover before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-pos"
        : "font-medium text-fg-2 hover:bg-raised hover:text-fg",
  );
  const body = (
    <>
      <Icon size={large ? 18 : ICON_SIZE} aria-hidden="true" className="flex-none" />
      <span className="flex-1">{item.label}</span>
      {note && <span className={cx("text-2xs font-semibold", item.status === "plan" ? "text-faint" : "text-soon")}>{item.status === "plan" ? <LockIcon size={10} /> : note}</span>}
      {item.status === "plan" && <span className="sr-only">(cần gói dịch vụ)</span>}
    </>
  );
  if (item.status === "soon") return <span role="link" aria-disabled="true" tabIndex={0} className={cls}>{body}</span>;
  return <Link href={item.href} aria-current={item.active ? "page" : undefined} className={cls}>{body}</Link>;
}

/** Ngăn kéo điện thoại (dưới 768px, mở từ mép phải): đủ mục theo nhóm có tên nhóm, mục con của trang đang mở, `footer` ở đáy. */
function MobileDrawer({ groups, open, onClose, search, footer, opener }: { groups: NavGroup[]; search?: ReactNode; open: boolean; onClose: () => void; footer?: ReactNode; opener: RefObject<HTMLButtonElement | null> }) {
  const closeBtn = useRef<HTMLButtonElement>(null);
  // Gắn vào <body>: header có backdrop-filter thì phần tử fixed bên trong bị giới hạn trong header
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  useEffect(() => {
    if (!open) return;
    closeBtn.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { onClose(); opener.current?.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; document.removeEventListener("keydown", onKey); };
  }, [open, onClose, opener]);
  if (!mounted) return null;
  return createPortal(
    <div inert={!open} className={cx("fixed inset-0 z-50 transition-[visibility] duration-200 md:hidden", open ? "visible" : "invisible")}>
      <div aria-hidden="true" onClick={onClose} className={cx("absolute inset-0 bg-black/60 transition-opacity duration-200", open ? "opacity-100" : "opacity-0")} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        className={cx(
          "absolute inset-y-0 right-0 flex w-[min(20rem,86vw)] flex-col border-l border-line bg-surface shadow-2xl transition-transform duration-200 ease-out",
          open ? "translate-x-0" : "translate-x-full",
        )}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-line px-4">
          <Paper2ProLogo />
          <button
            ref={closeBtn}
            type="button"
            onClick={() => { onClose(); opener.current?.focus(); }}
            aria-label="Đóng menu"
            className="grid size-10 cursor-pointer place-items-center rounded-lg border-0 bg-transparent text-muted transition-colors hover:bg-raised hover:text-fg focus-visible:outline-2 focus-visible:outline-pos"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        {search && <div className="shrink-0 px-3 pt-3">{search}</div>}
        <nav aria-label="Trang" className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-3 py-4">
          {groups.map((g) => (
            <div key={g.id} className="flex flex-col gap-0.5">
              <span className="px-2.5 pb-1 text-2xs font-semibold tracking-wider text-faint uppercase">{g.label}</span>
              {g.items.map((item) => (
                <Fragment key={item.id}>
                  <PanelItem item={item} large />
                  {item.sub && item.active && (
                    <div role="group" aria-label={item.sub.label} className="ml-[21px] flex flex-col gap-0.5 py-1">
                      {item.sub.items.map((s) => (
                        <Link
                          key={s.href}
                          href={s.href}
                          onClick={s.onClick}
                          aria-current={s.active ? "page" : undefined}
                          className={cx("flex h-10 items-center border-l-2 pl-3 text-sm transition-colors", s.active ? "border-pos font-semibold text-pos-hover" : "border-line font-medium text-muted hover:text-fg")}
                        >
                          {s.label}
                        </Link>
                      ))}
                    </div>
                  )}
                </Fragment>
              ))}
            </div>
          ))}
        </nav>
        {footer && <div className="shrink-0 border-t border-line p-3 empty:hidden">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

const noop = () => () => {};

/** Nút icon của vùng tiện ích: cùng cỡ, cùng trạng thái rê chuột, focus. */
export const UTILITY_BTN = "group relative grid size-9 max-md:after:absolute max-md:after:-inset-1 flex-none cursor-pointer place-items-center rounded-lg border-0 bg-transparent p-0 text-fg-2 outline-none transition-colors duration-150 hover:bg-fg/10 hover:text-fg focus-visible:ring-2 focus-visible:ring-fg/70 aria-expanded:bg-fg/15 aria-expanded:text-fg";

/** Thanh trên cùng. `search`, `paper`, `notifications`, `account`, `cta`: phần tử của vùng tiện ích do
 *  Sidebar dựng (đã tự lo hiện ẩn theo tài khoản; `cta` là nút chính như nút Trade của IBKR). `drawerSearch`: ô tìm ở đầu ngăn kéo; `drawerFooter`: đáy ngăn kéo
 *  điện thoại (mở tài khoản thật, đăng nhập của người chơi thử). */
export function TopNav({ groups, search, drawerSearch, paper, notifications, account, cta, drawerFooter }: {
  groups: NavGroup[];
  search?: ReactNode;
  drawerSearch?: (close: () => void) => ReactNode;
  paper?: ReactNode;
  notifications?: ReactNode;
  account?: ReactNode;
  cta?: ReactNode;
  drawerFooter?: ReactNode;
}) {
  const pathname = usePathname();
  const [drawerOn, setDrawerOn] = useState<string | null>(null);
  const drawerOpen = drawerOn === pathname;   // đổi trang thì tự đóng
  const closeDrawer = useCallback(() => setDrawerOn(null), []);
  const burger = useRef<HTMLButtonElement>(null);
  return (
    // Nền đặc (không làm mờ): bảng thả của chuông, tài khoản (fixed) không bị giới hạn trong header
    <header className="w-full border-b border-line bg-nav-teal">
      <div className="flex h-16 items-center gap-2 px-4 max-[359px]:gap-1 max-[359px]:px-2 sm:px-6 md:gap-3">
        <Link href="/" aria-label="Paper2Pro – trang chủ" className="flex min-h-10 shrink-0 items-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-pos/60 md:mr-4 xl:mr-6 min-[1500px]:mr-10">
          <Paper2ProLogo className="max-sm:[&>span]:hidden" />
        </Link>
        <div className="hidden h-full min-w-0 flex-1 md:flex">
          <PriorityNav groups={groups} />
        </div>
        {/* Vùng tiện ích: tìm mã, số dư tài khoản, thông báo, ảnh đại diện, nút chính. Không viền từng nút: chỉ nút chính và ô
            tìm có nền, phần còn lại hiện nền khi rê chuột (22/12/2026) */}
        <div className="ml-auto flex shrink-0 items-center gap-1.5 max-[359px]:gap-0.5 md:ml-0">
          {search}
          {paper}
          {notifications}
          <span className="ml-0.5 md:mr-1.5">{account}</span>
          {cta}
          <button
            ref={burger}
            type="button"
            onClick={() => setDrawerOn(drawerOpen ? null : pathname)}
            aria-expanded={drawerOpen}
            aria-label="Mở menu"
            className={cx(UTILITY_BTN, "-mr-1 md:hidden")}
          >
            <Menu size={20} aria-hidden="true" />
          </button>
        </div>
      </div>
      <MobileDrawer groups={groups} open={drawerOpen} onClose={closeDrawer} search={drawerSearch?.(closeDrawer)} footer={drawerFooter} opener={burger} />
    </header>
  );
}
