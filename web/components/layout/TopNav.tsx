"use client";

// Thanh điều hướng trên cùng: dưới 1280px, và từ 1280px khi người dùng chọn menu hàng trên cùng (lib/dock.ts). Ba vùng:
// logo; menu chính (nhóm Tổng quan, Đầu tư, Phân tích, Kiến thức ngăn bằng vạch mảnh, mục thiếu chỗ vào "Thêm" theo
// `priority` của navItems.ts); vùng tiện ích (tìm, mở tài khoản thật, đổi bố cục menu, thông báo, tài khoản). Dưới 768px
// menu chính thành ngăn kéo mở bằng nút ☰ ở mép phải. Mục đang chọn tính từ đường dẫn (navItems.ts), không theo lần bấm.
import { ChevronDown, Menu, PanelLeft, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { MamolaLogo } from "@/components/common/MamolaLogo";
import { LockIcon } from "@/components/billing/PlanRequired";
import { cx } from "@/components/ui/Card";
import { HoverTip } from "@/components/ui/HoverTip";
import { SLIDE_EASE, useSlidingIndicator } from "@/lib/useSlidingIndicator";
import { statusNote, type NavGroup, type NavItem } from "./navItems";

const ICON_SIZE = 16;

/** Nội dung một mục: icon, nhãn, dấu khóa hoặc chấm "Sắp ra mắt". Dùng cho mục thật và bản đo bề ngang. */
function ItemBody({ item }: { item: NavItem }) {
  const Icon = item.icon;
  return (
    <>
      <span className="relative flex">
        <Icon size={ICON_SIZE} aria-hidden="true" />
        {item.status === "plan-soon" && <span aria-hidden="true" className="absolute -top-1 -right-1 size-1.5 rounded-full bg-soon" />}
      </span>
      <span>{item.label}</span>
      {item.status === "plan" && <LockIcon size={10} />}
    </>
  );
}

function itemClass(item: NavItem) {
  return cx(
    "group relative flex h-9 shrink-0 items-center gap-2 rounded-lg px-2.5 text-[13px] whitespace-nowrap outline-none transition-colors duration-150 2xl:text-sm",
    "focus-visible:ring-2 focus-visible:ring-pos/60",
    item.status === "soon"
      ? "cursor-not-allowed font-medium text-faint"
      : item.active
        ? "font-semibold text-pos"
        : "font-medium text-muted hover:bg-raised/70 hover:text-fg",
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
    <Link href={item.href} aria-current={item.active ? "page" : undefined} data-top-active={item.active ? "" : undefined} className={itemClass(item)}>
      <ItemBody item={item} />
      {note && <span className="sr-only">({note})</span>}
      {note && <HoverTip>{item.label} · <span className={item.status === "plan" ? "text-muted" : "text-soon"}>{note}</span></HoverTip>}
    </Link>
  );
}

/** Vạch ngăn nhóm; bọc lề ngang trong phần tử để bản đo lấy đủ bề ngang. */
function GroupDivider(props: { "data-measure-divider"?: string }) {
  return <span aria-hidden="true" className="flex h-9 shrink-0 items-center px-2" {...props}><span className="h-4 w-px bg-line-strong" /></span>;
}

const GAP = 2;   // gap-0.5 giữa các phần tử của hàng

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
      const divW = meas.querySelector<HTMLElement>("[data-measure-divider]")?.offsetWidth ?? 0;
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
  const line = useSlidingIndicator(navRef, "[data-top-active]", [pathname, navKey, hidden]);

  return (
    <nav ref={navRef} aria-label="Trang" className="relative flex h-full min-w-0 flex-1 basis-0 items-center">
      <ul className="m-0 flex h-full min-w-0 list-none items-center gap-0.5 overflow-hidden p-0">
        {visibleGroups.map((g, gi) => (
          <Fragment key={g.id}>
            {gi > 0 && <li aria-hidden="true" className="flex"><GroupDivider /></li>}
            {g.items.filter(isShown).map((item) => <li key={item.id} className="flex"><BarItem item={item} /></li>)}
          </Fragment>
        ))}
      </ul>
      {overflow.length > 0 && <MoreMenu groups={overflow} active={overflowActive} />}
      {/* Gạch chân mục đang chọn, sát mép dưới thanh; trượt khi đổi trang */}
      <span
        aria-hidden="true"
        className={cx("pointer-events-none absolute bottom-0 left-0 h-0.5 rounded-full bg-pos", line.animate && cx("transition-[transform,width,opacity]", SLIDE_EASE), line.box?.shown ? "opacity-100" : "opacity-0")}
        style={line.box ? { transform: `translateX(${line.box.x + 10}px)`, width: Math.max(0, line.box.w - 20) } : undefined}
      />
      {/* Bản đo: đủ mục, vạch ngăn và nút Thêm, không nhìn thấy, không bấm được */}
      <div aria-hidden="true" inert className="pointer-events-none invisible absolute top-0 left-0 h-0 w-0 overflow-hidden">
        <div ref={measureRef} className="flex w-max items-center">
          {all.map((item) => <span key={item.id} data-measure-id={item.id} className={itemClass(item)}><ItemBody item={item} /></span>)}
          <GroupDivider data-measure-divider="" />
          <span data-measure-more="" className={moreClass(false)}>Thêm<ChevronDown size={14} aria-hidden="true" /></span>
        </div>
      </div>
    </nav>
  );
}

function moreClass(active: boolean) {
  return cx(
    "group relative flex h-9 shrink-0 cursor-pointer items-center gap-1 rounded-lg border-0 bg-transparent px-2.5 text-[13px] whitespace-nowrap outline-none transition-colors duration-150 2xl:text-sm",
    "focus-visible:ring-2 focus-visible:ring-pos/60 aria-expanded:bg-raised aria-expanded:text-fg",
    active ? "font-semibold text-pos" : "font-medium text-muted hover:bg-raised/70 hover:text-fg",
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
    <div ref={box} className="relative flex shrink-0 pl-0.5" data-top-active={active ? "" : undefined}>
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpenOn(open ? null : pathname)}
        className={moreClass(active)}
      >
        Thêm
        <ChevronDown size={14} aria-hidden="true" className={cx("transition-transform duration-150", open && "rotate-180")} />
      </button>
      {open && (
        <div
          id={panelId}
          className="absolute top-full right-0 z-50 mt-2 flex w-60 flex-col gap-1 rounded-xl border border-line-strong bg-surface p-1.5 shadow-2xl shadow-black/30 transition duration-150 starting:-translate-y-1 starting:opacity-0"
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
      {item.status === "plan" && <span className="sr-only">(cần gói)</span>}
    </>
  );
  if (item.status === "soon") return <span role="link" aria-disabled="true" tabIndex={0} className={cls}>{body}</span>;
  return <Link href={item.href} aria-current={item.active ? "page" : undefined} className={cls}>{body}</Link>;
}

/** Ngăn kéo điện thoại (dưới 768px, mở từ mép phải): đủ mục theo nhóm có tên nhóm, mục con của trang đang mở, `footer` ở đáy. */
function MobileDrawer({ groups, open, onClose, footer, opener }: { groups: NavGroup[]; open: boolean; onClose: () => void; footer?: ReactNode; opener: RefObject<HTMLButtonElement | null> }) {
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
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-line px-4">
          <MamolaLogo size="sm" />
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
        <nav aria-label="Trang" className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-3 py-4">
          {groups.map((g) => (
            <div key={g.id} className="flex flex-col gap-0.5">
              <span className="px-2.5 pb-1 text-2xs font-semibold tracking-wider text-faint uppercase">{g.label}</span>
              {g.items.map((item) => (
                <Fragment key={item.id}>
                  <PanelItem item={item} large />
                  {item.sub && (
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
export const UTILITY_BTN = "group relative grid size-9 flex-none cursor-pointer place-items-center rounded-lg border-0 bg-transparent p-0 text-muted outline-none transition-colors duration-150 hover:bg-raised/70 hover:text-fg focus-visible:ring-2 focus-visible:ring-pos/60 aria-expanded:bg-raised aria-expanded:text-fg";

/** Thanh trên cùng. `search`, `realAccount`, `notifications`, `account`: phần tử của vùng tiện ích do Sidebar dựng (đã tự lo
 *  hiện ẩn theo tài khoản). `drawerFooter`: đáy ngăn kéo điện thoại (mở tài khoản thật, đăng nhập của người chơi thử). */
export function TopNav({ groups, topMode, onToggleTop, search, realAccount, notifications, account, drawerFooter }: {
  groups: NavGroup[];
  topMode: boolean;
  onToggleTop: () => void;
  search?: ReactNode;
  realAccount?: ReactNode;
  notifications?: ReactNode;
  account?: ReactNode;
  drawerFooter?: ReactNode;
}) {
  const pathname = usePathname();
  const [drawerOn, setDrawerOn] = useState<string | null>(null);
  const drawerOpen = drawerOn === pathname;   // đổi trang thì tự đóng
  const closeDrawer = useCallback(() => setDrawerOn(null), []);
  const burger = useRef<HTMLButtonElement>(null);
  return (
    // Làm mờ nền chỉ khi thanh ghim ở đỉnh (menu hàng trên cùng); màn hẹp nền đặc để bảng thả của chuông, tài khoản
    // (fixed) không bị giới hạn trong header
    <header className="w-full border-b border-line bg-sunken menu-top:bg-sunken/90 menu-top:backdrop-blur-xl">
      <div className="flex h-14 items-center gap-2 px-4 sm:px-6 md:h-[60px] md:gap-3">
        <Link href="/" aria-label="Mamola – trang chủ" className="flex min-h-10 shrink-0 items-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-pos/60 md:mr-2 xl:mr-4">
          <MamolaLogo size="sm" />
        </Link>
        <div className="hidden h-full min-w-0 flex-1 md:flex">
          <PriorityNav groups={groups} />
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-1 md:ml-0 md:border-l md:border-line md:pl-3">
          {search}
          {realAccount}
          {/* Đổi bố cục menu (chỉ từ 1280px; màn hẹp menu luôn ở trên) */}
          {topMode && (
            <button type="button" onClick={onToggleTop} aria-pressed={topMode} aria-label="Chuyển menu sang thanh bên trái" className={cx(UTILITY_BTN, "max-xl:hidden")}>
              <PanelLeft size={18} aria-hidden="true" />
              <HoverTip>Chuyển menu sang thanh bên trái</HoverTip>
            </button>
          )}
          {notifications}
          {account}
          <button
            ref={burger}
            type="button"
            onClick={() => setDrawerOn(drawerOpen ? null : pathname)}
            aria-expanded={drawerOpen}
            aria-label="Mở menu"
            className={cx(UTILITY_BTN, "-mr-1.5 md:hidden")}
          >
            <Menu size={20} aria-hidden="true" />
          </button>
        </div>
      </div>
      <MobileDrawer groups={groups} open={drawerOpen} onClose={closeDrawer} footer={drawerFooter} opener={burger} />
    </header>
  );
}
