"use client";

// Màn hình chi tiết một thông báo (trang /thong-bao): tiêu đề, nội dung đầy đủ, các nhóm số liệu theo loại tin, nút mở
// trang liên quan. Mọi con số lấy từ `data` do server ghi lúc xảy ra sự kiện; giao diện chỉ định dạng
// (.claude/rules/money.md). Mỗi nhóm tin có bố cục riêng, không ép chung một bảng.
import { ArrowRight, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { pnlTone, SIDE } from "@/components/paper/labels";
import {
  fmtBoardPrice, fmtDate, fmtDateTime, fmtInt, fmtMoney, fmtPct2, fmtPnl, fmtRate, fmtWeight,
} from "@/lib/format";
import { categoryLabel } from "@/lib/notifications";
import type { NotificationDetail as Detail } from "@/lib/types";
import { NotificationIcon } from "./NotificationIcon";

const num = (x: unknown) => (typeof x === "number" ? x : null);
const str = (x: unknown) => (typeof x === "string" ? x : null);

function Row({ label, children, tone, text }: { label: string; children: ReactNode; tone?: string; text?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className={cx("m-0 text-right text-[13px]", text ? "font-medium" : "font-mono tabular-nums", tone ?? "text-fg")}>{children}</dd>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col">
      <h3 className="m-0 mb-1 text-2xs font-semibold tracking-wide text-muted uppercase">{title}</h3>
      <dl className="m-0 divide-y divide-line border-y border-line">{children}</dl>
    </section>
  );
}

/** Dải tóm tắt đầu màn hình: chữ lớn bên trái, giá trị nổi bật bên phải. */
function Headline({ left, right }: { left: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-4 rounded-lg bg-sunken px-4 py-3">
      <div className="flex min-w-0 flex-col gap-1">{left}</div>
      {right && <div className="flex flex-none flex-col items-end gap-1 text-right">{right}</div>}
    </div>
  );
}

const Caption = ({ children }: { children: ReactNode }) => <span className="text-2xs text-muted">{children}</span>;

function Trade({ d }: { d: Record<string, unknown> }) {
  const side = str(d.side);
  const kind = str(d.kind) ?? "";
  const filled = num(d.filled) ?? 0;
  const realized = num(d.realized_vnd);
  const value = num(d.value_vnd);
  return (
    <>
      <Headline
        left={<>
          <Caption>Mã cổ phiếu</Caption>
          <span className="font-mono text-xl font-semibold text-fg">{str(d.symbol) ?? "—"}</span>
        </>}
        right={realized != null ? <>
          <Caption>Lãi lỗ đã chốt</Caption>
          <span className={cx("font-mono text-sm font-semibold tabular-nums", pnlTone(realized))}>{fmtPnl(realized, num(d.realized_pct))}</span>
        </> : value != null ? <>
          <Caption>Giá trị khớp</Caption>
          <span className="font-mono text-sm font-semibold text-fg tabular-nums">{fmtMoney(value)}</span>
        </> : undefined}
      />
      <Section title="Lệnh">
        <Row label="Tài khoản" text>{str(d.account) ?? "—"}</Row>
        <Row label="Loại lệnh" tone={side === "sell" ? "text-neg" : "text-pos"} text>{side ? `${SIDE[side]} ${kind}` : "—"}</Row>
        <Row label="Giá đặt">{kind === "LO" ? fmtBoardPrice(num(d.price)) : kind || "—"}</Row>
        <Row label="Khối lượng đặt">{fmtInt(num(d.quantity))}</Row>
      </Section>
      {(filled > 0 || num(d.avg_price) != null) && (
        <Section title="Khớp lệnh">
          <Row label="Khối lượng khớp">{fmtInt(filled)}</Row>
          {num(d.avg_price) != null && <Row label="Giá khớp TB">{fmtBoardPrice(num(d.avg_price))}</Row>}
          {value != null && <Row label="Giá trị khớp">{fmtMoney(value)}</Row>}
          {num(d.fee_vnd) != null && <Row label="Phí">{fmtMoney(num(d.fee_vnd))}</Row>}
          {side === "sell" && num(d.tax_vnd) != null && <Row label="Thuế bán">{fmtMoney(num(d.tax_vnd))}</Row>}
          {realized != null && <Row label="Lãi lỗ đã chốt" tone={pnlTone(realized)}>{fmtPnl(realized, num(d.realized_pct))}</Row>}
        </Section>
      )}
      <Section title="Thời gian">
        <Row label="Phiên">{fmtDate(str(d.session_date))}</Row>
        <Row label="Đặt lúc">{fmtDateTime(str(d.placed_at))}</Row>
        {str(d.last_fill_at) && <Row label="Khớp lần cuối">{fmtDateTime(str(d.last_fill_at))}</Row>}
      </Section>
    </>
  );
}

function Risk({ d, kind }: { d: Record<string, unknown>; kind: string }) {
  if (kind === "margin_call") {
    return (
      <>
        <Headline
          left={<><Caption>Tỷ lệ ký quỹ (Rtt)</Caption><span className="font-mono text-xl font-semibold text-neg tabular-nums">{fmtWeight(num(d.rtt_pct))}</span></>}
          right={<><Caption>Dư nợ</Caption><span className="font-mono text-sm font-semibold text-fg tabular-nums">{fmtMoney(num(d.debt_vnd))}</span></>}
        />
        <Section title="Ngưỡng Margin">
          <Row label="Ngưỡng Call">{fmtRate(num(d.call_pct))}</Row>
          <Row label="Ngưỡng bán giải chấp">{fmtRate(num(d.force_pct))}</Row>
        </Section>
        <Section title="Tài khoản">
          <Row label="Tài khoản" text>{str(d.account) ?? "—"}</Row>
          <Row label="Phiên">{fmtDate(str(d.day))}</Row>
        </Section>
      </>
    );
  }
  const loss = str(d.side) === "loss";
  return (
    <>
      <Headline
        left={<><Caption>Mã cổ phiếu</Caption><span className="font-mono text-xl font-semibold text-fg">{str(d.symbol) ?? "—"}</span></>}
        right={<><Caption>Loại quy tắc</Caption>
          <span className={cx("rounded px-1.5 py-0.5 text-2xs font-semibold", loss ? "bg-notice-warn/12 text-notice-warn" : "bg-pos/12 text-pos")}>
            {loss ? "Chốt lỗ" : "Chốt lãi"}
          </span></>}
      />
      <Section title="Quy tắc">
        <Row label="Quy tắc" text>{str(d.rule) ?? "—"}</Row>
        <Row label="Tài khoản" text>{str(d.account) ?? "—"}</Row>
        <Row label="Phiên đạt">{fmtDate(str(d.day))}</Row>
        <Row label="Nắm giữ từ">{fmtDate(str(d.opened))}</Row>
      </Section>
    </>
  );
}

function Contest({ d }: { d: Record<string, unknown> }) {
  const roi = num(d.roi_pct);
  const rank = num(d.rank);
  return (
    <>
      <Headline
        left={<><Caption>ROI</Caption><span className={cx("font-mono text-xl font-semibold tabular-nums", pnlTone(roi))}>{fmtPct2(roi)}</span></>}
        right={<><Caption>Hạng</Caption>
          <span className="font-mono text-sm font-semibold text-fg tabular-nums">
            {d.frozen ? "Đang đóng băng" : rank != null ? `${fmtInt(rank)}/${fmtInt(num(d.entrants))}` : "—"}
          </span></>}
      />
      <Section title="Giải đấu">
        <Row label="Giải" text>{str(d.name) ?? "—"}</Row>
        <Row label="Phiên">{fmtDate(str(d.day))}</Row>
        {/* Lưu số dương như bảng xếp hạng; hiện số âm như trang giải (ContestDetailView) */}
        {num(d.max_drawdown_pct) != null && <Row label="Sụt giảm lớn nhất">{fmtPct2(-(num(d.max_drawdown_pct) ?? 0))}</Row>}
        <Row label="Phiên có lệnh khớp">{fmtInt(num(d.active_sessions))}/{fmtInt(num(d.required))}</Row>
        {num(d.sessions_left) != null && <Row label="Phiên còn lại">{fmtInt(num(d.sessions_left))}</Row>}
      </Section>
    </>
  );
}

function Certificate({ d }: { d: Record<string, unknown> }) {
  return (
    <>
      <Headline
        left={<><Caption>Chứng nhận</Caption><span className="text-base font-semibold text-fg">{`Cấp ${fmtInt(num(d.level))}`}</span></>}
        right={<><Caption>Mã</Caption><span className="font-mono text-sm font-semibold text-fg tabular-nums">{str(d.code) ?? "—"}</span></>}
      />
      <Section title="Bài thi tổng hợp">
        <Row label="Điểm">{`${fmtInt(num(d.score))}/100`}</Row>
      </Section>
    </>
  );
}

function Journey({ d }: { d: Record<string, unknown> }) {
  const n = num(d.number);
  const xp = num(d.xp) ?? 0;
  const gems = num(d.gems) ?? 0;
  return (
    <>
      <Headline
        left={<><Caption>{n != null ? `Chặng ${n}` : "Phần thưởng"}</Caption><span className="text-base font-semibold text-fg">{str(d.title) ?? "—"}</span></>}
      />
      <Section title="Phần thưởng chờ nhận">
        {xp > 0 && <Row label="Sao kinh nghiệm">{`+${fmtInt(xp)} XP`}</Row>}
        {gems > 0 && <Row label="Ngọc">{`+${fmtInt(gems)}`}</Row>}
      </Section>
    </>
  );
}

const SOURCES: Record<string, string> = { payment: "Thanh toán", manual: "Quản trị viên", guest: "Khách mời", contest: "Giải đấu" };

function Account({ d, kind }: { d: Record<string, unknown>; kind: string }) {
  if (kind === "activated") {
    return <Section title="Tài khoản"><Row label="Kích hoạt lúc">{fmtDateTime(str(d.activated_at))}</Row></Section>;
  }
  return (
    <>
      <Headline
        left={<><Caption>Gói</Caption><span className="text-base font-semibold text-fg">{str(d.plan_name) ?? "—"}</span></>}
        right={<><Caption>Dùng tới hết</Caption><span className="font-mono text-sm font-semibold text-fg tabular-nums">{fmtDate(str(d.end))}</span></>}
      />
      <Section title="Hạn dùng">
        {kind === "plan_granted" && <Row label="Nguồn" text>{SOURCES[str(d.source) ?? ""] ?? "—"}</Row>}
        {kind === "plan_granted" && <Row label="Số ngày cộng">{fmtInt(num(d.days))}</Row>}
        {kind === "plan_granted" && <Row label="Từ ngày">{fmtDate(str(d.start))}</Row>}
        <Row label="Ngày cuối">{fmtDate(str(d.end))}</Row>
        {kind === "plan_expiring" && <Row label="Còn lại">{`${fmtInt(num(d.days_left))} ngày`}</Row>}
      </Section>
    </>
  );
}

function Body({ item }: { item: Detail }) {
  switch (item.category) {
    case "contest": return <Contest d={item.data} />;
    case "risk": return <Risk d={item.data} kind={item.kind} />;
    case "account": return <Account d={item.data} kind={item.kind} />;
    case "journey": return item.kind === "certificate" ? <Certificate d={item.data} /> : <Journey d={item.data} />;
    default: return <Trade d={item.data} />;
  }
}

function linkLabel(item: Detail): string {
  if (item.category === "risk") return item.kind === "margin_call" ? "Xem tài sản" : "Mở Đặt lệnh";
  if (item.category === "contest") return "Xem giải đấu";
  if (item.kind === "certificate") return "Xem chứng nhận";
  if (item.category === "journey" || item.kind === "activated") return "Mở Hành trình";
  if (item.category === "account") return "Xem gói đăng ký";
  return "Xem sổ lệnh";
}

export function NotificationDetail({ item, onClose, focusOnOpen }: {
  item: Detail; onClose: () => void; focusOnOpen: boolean;
}) {
  // Màn hẹp (ngăn kéo): đưa focus vào tiêu đề tin khi mở
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focusOnOpen) heading.current?.focus();
  }, [item.id, focusOnOpen]);
  return (
    <article aria-labelledby={`tb-${item.id}`} className="flex flex-col gap-5">
      <header className="flex items-start gap-3">
        <NotificationIcon kind={item.kind} size="lg" />
        <div className="flex min-w-0 flex-1 flex-col gap-1 pt-0.5">
          <h2 id={`tb-${item.id}`} ref={heading} tabIndex={-1} className="m-0 text-base leading-snug font-semibold outline-none">{item.title}</h2>
          <span className="text-xs text-muted">
            {categoryLabel(item.category)} · <span className="font-mono tabular-nums">{fmtDateTime(item.created)}</span>
          </span>
        </div>
        <button type="button" onClick={onClose} aria-label="Đóng chi tiết"
          className="-mt-1 -mr-1 grid size-9 max-wide:size-10 flex-none cursor-pointer place-items-center rounded-lg border-0 bg-transparent text-muted hover:bg-raised hover:text-fg">
          <X aria-hidden="true" className="size-4" />
        </button>
      </header>
      <p className="m-0 text-sm leading-relaxed text-fg-2">{item.body}</p>
      <Body item={item} />
      {item.link && (
        <Link href={item.link}
          className="inline-flex h-10 items-center justify-center gap-2 self-start rounded-lg bg-pos px-4 text-sm font-semibold text-on-pos transition-colors hover:bg-pos-hover">
          {linkLabel(item)}
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      )}
    </article>
  );
}
