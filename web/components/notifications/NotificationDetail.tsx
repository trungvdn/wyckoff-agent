"use client";

// Màn hình chi tiết một thông báo (trang /thong-bao): tiêu đề, nội dung đầy đủ, các nhóm số liệu theo loại tin, nút mở
// trang liên quan. Mọi con số lấy từ `data` do server ghi lúc xảy ra sự kiện; giao diện chỉ định dạng
// (.claude/rules/money.md). Mỗi nhóm tin có bố cục riêng, không ép chung một bảng; loại tin không có bảng số liệu
// (lời thách đấu, Dự Đoán Phiên Mai, giải nhóm) không mượn bảng của giải tháng để khỏi hiện ô trống.
// Thứ tự: con số chính (font hẹp `font-figure`), nút mở trang liên quan ngay dưới, rồi các bảng số liệu.
import { ArrowRight, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { pnlTone, SIDE } from "@/components/paper/labels";
import {
  fmtBoardPrice, fmtDate, fmtDateTime, fmtDec2, fmtInt, fmtMoney, fmtPct2, fmtPnl, fmtPrice, fmtRate, fmtWeight,
} from "@/lib/format";
import { categoryLabel } from "@/lib/notifications";
import type { NotificationDetail as Detail } from "@/lib/types";
import { CategoryGlyph, NotificationIcon, SeverityBadge } from "./NotificationIcon";

const num = (x: unknown) => (typeof x === "number" ? x : null);
const str = (x: unknown) => (typeof x === "string" ? x : null);

function Row({ label, children, tone, text }: { label: string; children: ReactNode; tone?: string; text?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt className="flex-none text-sm text-muted">{label}</dt>
      <dd className={cx("m-0 min-w-0 text-right text-sm break-words", text ? "font-medium" : "font-medium tabular-nums", tone ?? "text-fg")}>{children}</dd>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col">
      <h3 className="m-0 border-b border-line-strong pb-2 text-sm font-semibold text-fg">{title}</h3>
      <dl className="m-0 divide-y divide-line">{children}</dl>
    </section>
  );
}

/** Con số chính đầu màn hình: chú thích nhỏ trên, số lớn font hẹp; giá trị phụ bên phải. */
function Headline({ left, right }: { left: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 rounded-xl bg-sunken px-4 py-3.5">
      <div className="flex min-w-0 flex-col gap-0.5">{left}</div>
      {right && <div className="flex flex-none flex-col items-end gap-0.5 text-right">{right}</div>}
    </div>
  );
}

/** Số lớn của dải đầu: font hẹp như bảng điện, chữ số đều cột. */
const Figure = ({ children, tone, small }: { children: ReactNode; tone?: string; small?: boolean }) => (
  <span className={cx("font-figure leading-tight font-semibold tabular-nums", small ? "text-lg" : "text-[28px]", tone ?? "text-fg")}>{children}</span>
);

const Caption = ({ children }: { children: ReactNode }) => <span className="text-xs text-muted">{children}</span>;

/** Phần thân theo loại tin: `head` là dải con số chính (nút hành động đặt ngay dưới), `rest` là các bảng số liệu. */
type Parts = { head?: ReactNode; rest?: ReactNode };

const Code = ({ children }: { children: ReactNode }) => <span className="font-mono text-lg font-semibold text-fg">{children}</span>;

function trade(d: Record<string, unknown>): Parts {
  const side = str(d.side);
  const kind = str(d.kind) ?? "";
  const filled = num(d.filled) ?? 0;
  const prior = num(d.prior_filled) ?? 0;      // lệnh đã sửa: phần các lệnh trước đã khớp, nằm trong khối lượng đặt
  const here = prior > 0 ? " ở lệnh này" : "";      // tiền, lãi lỗ chỉ của lệnh này, còn câu tin ghi tổng đã khớp
  const realized = num(d.realized_vnd);
  const value = num(d.value_vnd);
  const symbol = <><Caption>Mã cổ phiếu</Caption><Code>{str(d.symbol) ?? "—"}</Code></>;
  return {
    head: realized != null ? (
      <Headline left={<><Caption>Lãi lỗ đã chốt{here}</Caption><Figure tone={pnlTone(realized)} small>{fmtPnl(realized, num(d.realized_pct))}</Figure></>} right={symbol} />
    ) : value != null ? (
      <Headline left={<><Caption>Giá trị khớp{here}</Caption><Figure>{fmtMoney(value)}</Figure></>} right={symbol} />
    ) : (
      <Headline left={symbol} right={<><Caption>Khối lượng đặt</Caption><Figure small>{fmtInt(num(d.quantity))}</Figure></>} />
    ),
    rest: (
      <>
        <Section title="Lệnh">
          <Row label="Tài khoản" text>{str(d.account) ?? "—"}</Row>
          <Row label="Loại lệnh" tone={side === "sell" ? "text-neg" : "text-pos"} text>{side ? `${SIDE[side]} ${kind}` : "—"}</Row>
          <Row label="Giá đặt">{kind === "LO" ? fmtBoardPrice(num(d.price)) : kind || "—"}</Row>
          <Row label="Khối lượng đặt">{fmtInt(num(d.quantity))}</Row>
        </Section>
        {(filled > 0 || prior > 0 || num(d.avg_price) != null) && (
          <Section title="Khớp lệnh">
            {prior > 0 && <Row label="Khớp ở lệnh trước">{fmtInt(prior)}</Row>}
            <Row label={prior > 0 ? "Khớp ở lệnh này" : "Khối lượng khớp"}>{fmtInt(filled)}</Row>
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
    ),
  };
}

/** Nhóm mã dạng chip, bấm mở trang mã. `total` lớn hơn danh sách thì ghi phần còn lại. */
function Symbols({ title, symbols, total }: { title: string; symbols: string[]; total: number }) {
  if (!symbols.length) return null;
  return (
    <section className="flex flex-col gap-2.5">
      <h3 className="m-0 border-b border-line-strong pb-2 text-sm font-semibold text-fg">{title} <span className="font-normal text-muted tabular-nums">{fmtInt(total)}</span></h3>
      <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
        {symbols.map((s) => (
          <li key={s}><Link href={`/co-phieu/${s}`} className="inline-flex h-8 items-center rounded-md bg-sunken px-2.5 font-mono text-[13px] font-semibold text-fg hover:bg-raised max-sm:h-10">{s}</Link></li>
        ))}
        {total > symbols.length && <li className="inline-flex h-8 items-center px-1 text-[13px] text-muted tabular-nums max-sm:h-10">và {fmtInt(total - symbols.length)} mã khác</li>}
      </ul>
    </section>
  );
}

/** Bộ lọc đã lưu có mã mới khớp (#109): số mã, hai phiên so với nhau, danh sách mã. */
function screener(d: Record<string, unknown>): Parts {
  const list = (x: unknown) => (Array.isArray(x) ? x.map(String) : []);
  const entered = list(d.entered), left = list(d.left);
  return {
    head: <Headline
      left={<><Caption>Mã mới khớp</Caption><Figure>{fmtInt(num(d.entered_n) ?? entered.length)}</Figure></>}
      right={<><Caption>Đang khớp</Caption><Figure small>{fmtInt(num(d.count))}</Figure></>}
    />,
    rest: (
      <>
        <Symbols title="Mới khớp" symbols={entered} total={num(d.entered_n) ?? entered.length} />
        <Symbols title="Không còn khớp" symbols={left} total={num(d.left_n) ?? left.length} />
        <Section title="Bộ lọc">
          <Row label="Tên" text>{str(d.name) ?? "—"}</Row>
          <Row label="Phiên">{fmtDate(str(d.day))}</Row>
          <Row label="So với phiên">{fmtDate(str(d.before))}</Row>
        </Section>
      </>
    ),
  };
}

function risk(d: Record<string, unknown>, kind: string): Parts {
  if (kind === "margin_call") {
    return {
      head: <Headline
        left={<><Caption>Tỷ lệ ký quỹ (Rtt)</Caption><Figure tone="text-neg">{fmtWeight(num(d.rtt_pct))}</Figure></>}
        right={<><Caption>Dư nợ</Caption><Figure small>{fmtMoney(num(d.debt_vnd))}</Figure></>}
      />,
      rest: (
        <>
          <Section title="Ngưỡng Margin">
            <Row label="Ngưỡng Call">{fmtRate(num(d.call_pct))}</Row>
            <Row label="Ngưỡng bán giải chấp">{fmtRate(num(d.force_pct))}</Row>
          </Section>
          <Section title="Tài khoản">
            <Row label="Tài khoản" text>{str(d.account) ?? "—"}</Row>
            <Row label="Phiên">{fmtDate(str(d.day))}</Row>
          </Section>
        </>
      ),
    };
  }
  if (kind.startsWith("wyplan_")) {
    return {
      head: <Headline
        left={<><Caption>Mã cổ phiếu</Caption><Code>{str(d.symbol) ?? "—"}</Code></>}
        right={<><Caption>Đóng cửa</Caption><Figure small>{fmtPrice(num(d.close))}</Figure></>}
      />,
      rest: (
        <Section title="Kế hoạch của bạn">
          <Row label="Phiên">{fmtDate(str(d.day))}</Row>
          {num(d.level) != null && <Row label={kind === "wyplan_stop" ? "Mức cắt lỗ" : "Mốc xác nhận"}>{fmtPrice(num(d.level))}</Row>}
          {str(d.before) && <Row label="Trước đó" text>{str(d.before)}</Row>}
          {str(d.after) && <Row label="Hiện tại" text>{str(d.after)}</Row>}
        </Section>
      ),
    };
  }
  if (kind.startsWith("thesis_")) {
    const rows = Array.isArray(d.rows) ? (d.rows as { label: string; now: string; target: string; holds: boolean }[]) : [];
    return {
      head: <Headline
        left={<><Caption>Mã cổ phiếu</Caption><Code>{str(d.symbol) ?? "—"}</Code></>}
        right={<><Caption>Báo cáo</Caption><Figure small>{str(d.label) ?? "—"}</Figure></>}
      />,
      rest: (
        <Section title="Điều kiện vừa đổi">
          {rows.map((r) => <Row key={r.label + r.target} label={r.label} text>{r.now}, {r.holds ? "đã đạt" : "không còn đạt"} mốc {r.target}</Row>)}
        </Section>
      ),
    };
  }
  if (kind === "screener_match") return screener(d);
  if (kind.startsWith("ltsr_")) return pattern(d);
  const loss = str(d.side) === "loss";
  return {
    head: <Headline
      left={<><Caption>Mã cổ phiếu</Caption><Code>{str(d.symbol) ?? "—"}</Code></>}
      right={<><Caption>Loại quy tắc</Caption>
        <span className={cx("text-lg font-semibold", loss ? "text-notice-warn" : "text-pos")}>{loss ? "Chốt lỗ" : "Chốt lãi"}</span></>}
    />,
    rest: (
      <Section title="Quy tắc">
        <Row label="Quy tắc" text>{str(d.rule) ?? "—"}</Row>
        <Row label="Tài khoản" text>{str(d.account) ?? "—"}</Row>
        <Row label="Phiên đạt">{fmtDate(str(d.day))}</Row>
        <Row label="Nắm giữ từ">{fmtDate(str(d.opened))}</Row>
      </Section>
    ),
  };
}

function contest(d: Record<string, unknown>): Parts {
  const roi = num(d.roi_pct);
  const rank = num(d.rank);
  return {
    head: <Headline
      left={<><Caption>ROI</Caption><Figure tone={pnlTone(roi)}>{fmtPct2(roi)}</Figure></>}
      right={<><Caption>Hạng</Caption>
        <Figure small>{d.frozen ? "Đang đóng băng" : rank != null ? `${fmtInt(rank)}/${fmtInt(num(d.entrants))}` : "—"}</Figure></>}
    />,
    rest: (
      <Section title="Giải đấu">
        <Row label="Giải" text>{str(d.name) ?? "—"}</Row>
        <Row label="Phiên">{fmtDate(str(d.day))}</Row>
        {/* Lưu số dương như bảng xếp hạng; hiện số âm như trang giải (ContestDetailView) */}
        {num(d.max_drawdown_pct) != null && <Row label="Sụt giảm lớn nhất">{fmtPct2(-(num(d.max_drawdown_pct) ?? 0))}</Row>}
        <Row label="Phiên có lệnh khớp">{fmtInt(num(d.active_sessions))}/{fmtInt(num(d.required))}</Row>
        {num(d.sessions_left) != null && <Row label="Phiên còn lại">{fmtInt(num(d.sessions_left))}</Row>}
      </Section>
    ),
  };
}

function certificate(d: Record<string, unknown>): Parts {
  return {
    head: <Headline
      left={<><Caption>Chứng nhận</Caption><span className="text-lg font-semibold text-fg">{`Cấp ${fmtInt(num(d.level))}`}</span></>}
      right={<><Caption>Mã</Caption><span className="font-mono text-sm font-semibold text-fg">{str(d.code) ?? "—"}</span></>}
    />,
    rest: <Section title="Bài thi tổng hợp"><Row label="Điểm">{`${fmtInt(num(d.score))}/100`}</Row></Section>,
  };
}

function journey(d: Record<string, unknown>): Parts {
  const n = num(d.number);
  const xp = num(d.xp) ?? 0;
  const gems = num(d.gems) ?? 0;
  return {
    head: <Headline
      left={<><Caption>{n != null ? `Chặng ${n}` : "Phần thưởng"}</Caption><span className="text-lg font-semibold text-fg">{str(d.title) ?? "—"}</span></>}
    />,
    rest: (xp > 0 || gems > 0) && (
      <Section title="Phần thưởng chờ nhận">
        {xp > 0 && <Row label="Sao kinh nghiệm">{`+${fmtInt(xp)} XP`}</Row>}
        {gems > 0 && <Row label="Ngọc">{`+${fmtInt(gems)}`}</Row>}
      </Section>
    ),
  };
}

const SOURCES: Record<string, string> = { payment: "Thanh toán", manual: "Quản trị viên", guest: "Khách mời", contest: "Giải đấu" };

function account(d: Record<string, unknown>, kind: string): Parts {
  if (kind === "activated") {
    return { rest: <Section title="Tài khoản"><Row label="Kích hoạt lúc">{fmtDateTime(str(d.activated_at))}</Row></Section> };
  }
  return {
    head: <Headline
      left={<><Caption>Gói</Caption><span className="text-lg font-semibold text-fg">{str(d.plan_name) ?? "—"}</span></>}
      right={<><Caption>Dùng tới hết</Caption><Figure small>{fmtDate(str(d.end))}</Figure></>}
    />,
    rest: (
      <Section title="Hạn dùng">
        {kind === "plan_granted" && <Row label="Nguồn" text>{SOURCES[str(d.source) ?? ""] ?? "—"}</Row>}
        {kind === "plan_granted" && <Row label="Số ngày cộng">{fmtInt(num(d.days))}</Row>}
        {kind === "plan_granted" && <Row label="Từ ngày">{fmtDate(str(d.start))}</Row>}
        <Row label="Ngày cuối">{fmtDate(str(d.end))}</Row>
        {kind === "plan_expiring" && <Row label="Còn lại">{`${fmtInt(num(d.days_left))} ngày`}</Row>}
      </Section>
    ),
  };
}

/** Giải nhóm (#102): tên giải, hạng, điểm, ROI khi tin có (kết quả phiên, kết thúc); tin khác chỉ có tên giải. */
function league(d: Record<string, unknown>): Parts {
  const rank = num(d.rank);
  const entrants = num(d.entrants);
  const roi = num(d.roi_pct);
  const score = num(d.score);
  return {
    head: <Headline
      left={<><Caption>Giải nhóm</Caption><span className="text-lg font-semibold break-words text-fg">{str(d.name) ?? "—"}</span></>}
      right={rank != null ? <><Caption>Hạng</Caption>
        <Figure small>{entrants != null ? `${fmtInt(rank)}/${fmtInt(entrants)}` : fmtInt(rank)}</Figure></> : undefined}
    />,
    rest: (roi != null || score != null || str(d.day)) && (
      <Section title="Kết quả">
        {str(d.day) && <Row label="Phiên">{fmtDate(str(d.day))}</Row>}
        {roi != null && <Row label="ROI" tone={pnlTone(roi)}>{fmtPct2(roi)}</Row>}
        {score != null && <Row label="Điểm">{fmtDec2(score)}</Row>}
      </Section>
    ),
  };
}

/** Dự Đoán Phiên Mai (#103): ô bướm đậu và Hạt Mầm hái được; phiếu ba câu cũ thì số câu đúng. */
function pulse(d: Record<string, unknown>): Parts {
  const correct = num(d.correct);
  const seeds = num(d.seeds);
  const zones = Array.isArray(d.zones) ? d.zones.map(String) : null;
  if (zones) {
    return {
      head: <Headline left={<><Caption>Hái được</Caption><Figure>{seeds != null ? `+${fmtInt(seeds)}` : "—"}</Figure></>} />,
      rest: (
        <Section title="Bướm đậu ở">
          <Row label="VN-Index" text>{zones[0] ?? "—"}</Row>
          <Row label="Khối lượng HOSE" text>{zones[1] ?? "—"}</Row>
          <Row label="Phiên">{fmtDate(str(d.day))}</Row>
        </Section>
      ),
    };
  }
  return {
    head: <Headline
      left={<><Caption>Số câu đúng</Caption><Figure>{correct != null ? `${fmtInt(correct)}/3` : "—"}</Figure></>}
      right={seeds != null ? <><Caption>Hạt Mầm</Caption>
        <Figure small tone={seeds > 0 ? "text-pos" : "text-fg"}>{seeds > 0 ? `+${fmtInt(seeds)}` : fmtInt(seeds)}</Figure></> : undefined}
    />,
    rest: <Section title="Phiếu dự đoán"><Row label="Phiên">{fmtDate(str(d.day))}</Row></Section>,
  };
}

/** Mẫu hình LTSR đổi trạng thái (wyckoff/ltsr/alerts.py): từng mã kèm số liệu đã dùng để kết luận. */
function pattern(d: Record<string, unknown>): Parts {
  const items = Array.isArray(d.items) ? (d.items as { symbol: string; reason: string; score: number }[]) : [];
  return {
    rest: (
      <Section title={`Theo giá đóng cửa phiên ${fmtDate(str(d.day))}`}>
        {items.map((x) => <Row key={x.symbol} label={x.symbol} text>{x.reason} Điểm {fmtInt(x.score)}/100.</Row>)}
      </Section>
    ),
  };
}

/** Thách đấu 1v1 (#103): mã phòng và giải nhóm. Kết quả thắng, thua đã ghi trong nội dung tin theo góc nhìn người nhận. */
function duel(d: Record<string, unknown>): Parts {
  return {
    rest: (
      <Section title="Thách đấu">
        <Row label="Phòng">{str(d.duel) ?? "—"}</Row>
        {str(d.name) && <Row label="Giải nhóm" text>{str(d.name)}</Row>}
      </Section>
    ),
  };
}

function partsOf(item: Detail): Parts {
  switch (item.category) {
    case "contest":
      if (item.kind === "pulse_result") return pulse(item.data);
      if (item.kind.startsWith("duel_")) return duel(item.data);
      if (item.kind.startsWith("league_")) return league(item.data);
      if (item.kind === "ranked" || item.kind === "sessions_warning") return contest(item.data);
      return {};
    case "risk": return risk(item.data, item.kind);
    case "account": return account(item.data, item.kind);
    case "journey": return item.kind === "certificate" ? certificate(item.data) : journey(item.data);
    case "trade": return trade(item.data);
    default: return {};
  }
}

export function linkLabel(item: Pick<Detail, "category" | "kind">): string {
  if (item.kind.startsWith("wyplan_")) return "Mở kế hoạch";
  if (item.kind.startsWith("thesis_")) return "Mở luận điểm";
  if (item.kind === "screener_match") return "Mở bộ lọc";
  if (item.kind.startsWith("ltsr_")) return "Xem mẫu hình";
  if (item.category === "risk") return item.kind === "margin_call" ? "Xem tài sản" : "Mở Đặt lệnh";
  if (item.kind === "pulse_result") return "Mở Dự Đoán Phiên Mai";
  if (item.kind.startsWith("duel_")) return "Mở phòng thách đấu";
  if (item.kind.startsWith("league_")) return "Xem giải nhóm";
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
  const { head, rest } = partsOf(item);
  // Tin Khẩn: nút màu đỏ để hành động nổi bật đúng mức độ; tin khác nút thương hiệu
  const urgent = item.severity === "high";
  const cta = item.link && (
    <Link href={item.link}
      className={cx("inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors",
        urgent ? "bg-neg text-on-neg hover:bg-neg/90" : "bg-brand text-brand-on hover:bg-brand-light")}>
      {linkLabel(item)}
      <ArrowRight aria-hidden="true" className="size-4" />
    </Link>
  );
  return (
    <article aria-labelledby={`tb-${item.id}`} className="flex flex-col gap-5">
      <header className="flex items-start gap-3">
        <NotificationIcon kind={item.kind} size="lg" />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5 pt-0.5">
          <h2 id={`tb-${item.id}`} ref={heading} tabIndex={-1} className="m-0 text-lg leading-snug font-semibold break-words text-fg outline-none">{item.title}</h2>
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5 font-medium text-fg-2">
              <CategoryGlyph category={item.category} className="!size-3.5" />
              {categoryLabel(item.category)}
            </span>
            <time dateTime={item.created} className="tabular-nums">{fmtDateTime(item.created)}</time>
            <SeverityBadge severity={item.severity} />
          </span>
        </div>
        <button type="button" onClick={onClose} aria-label="Đóng chi tiết"
          className="-mt-1 -mr-1 grid size-11 flex-none cursor-pointer place-items-center rounded-lg border-0 bg-transparent text-muted transition-colors hover:bg-raised hover:text-fg wide:size-9">
          <X aria-hidden="true" className="size-4" />
        </button>
      </header>
      <p className="m-0 text-sm leading-relaxed break-words text-fg-2">{item.body}</p>
      {(head || cta) && (
        <div className="flex flex-col gap-3">
          {head}
          {cta}
        </div>
      )}
      {rest}
    </article>
  );
}
