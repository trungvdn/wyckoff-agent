"use client";

import { useEffect, useRef, useState } from "react";
import { useSwipe } from "./useSwipe";
import { FeatureQuiz } from "./FeatureQuiz";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  ArrowRight, BellRing, Bot, BookOpen, CalendarDays, ChartCandlestick, FileText, Filter, Gamepad2, Globe, Mail,
  Send, Sprout, Target, Trophy, Users, type LucideIcon,
} from "lucide-react";
import {
  GAMES_HREF, JOURNEY_HREF, MARKET_HREF, PAPER_BOARD_HREF, PORTFOLIO_HREF, SCREENER_HREF, TRIAL_START_HREF, courseHref,
} from "@/lib/market";
import { fmtBoardPrice, fmtDec2, fmtInt, fmtMoney, fmtPct2 } from "@/lib/format";
import { CARD, DemoNote, FOCUS, ModeBadge, SectionHead, WRAP } from "./parts";

function PaperMini() {
  const rows = [
    { side: "Mua", sym: "FPT", qty: 300, price: 131.5, status: "Đã khớp", tone: "text-pos" },
    { side: "Bán", sym: "MWG", qty: 200, price: 59.8, status: "Chờ khớp", tone: "text-notice-warn" },
    { side: "Mua", sym: "HPG", qty: 1000, price: 28.35, status: "Khớp một phần", tone: "text-notice-info" },
  ];
  return (
    <div className="rounded-xl border border-line bg-sunken p-3">
      <div className="mb-2 flex items-center justify-between text-xs">
        <span className="font-bold text-fg-2">Sổ lệnh hôm nay</span><DemoNote />
      </div>
      <table className="w-full text-[13px] tabular-nums">
        <caption className="sr-only">Sổ lệnh minh họa</caption>
        <thead>
          <tr className="text-left text-xs text-muted">
            {["Lệnh", "Mã", "KL", "Giá", "Trạng thái"].map((label, i) => (
              <th key={label} scope="col" className={i < 2 ? "font-medium" : "text-right font-medium"}>{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.sym} className="border-t border-line first:border-t-0">
              <td className={`py-2 font-bold ${r.side === "Mua" ? "text-pos" : "text-neg"}`}>{r.side}</td>
              <td className="py-2 font-bold">{r.sym}</td>
              <td className="py-2 text-right font-mono">{fmtInt(r.qty)}</td>
              <td className="py-2 text-right font-mono">{fmtBoardPrice(r.price)}</td>
              <td className={`py-2 text-right text-xs font-semibold ${r.tone}`}>{r.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-2 flex items-center justify-between border-t border-line pt-2 text-[13px]">
        <span className="text-muted">Tổng tài sản</span>
        <span className="font-mono font-semibold tabular-nums">{fmtMoney(103_482_500)} <span className="text-pos">({fmtPct2(3.48)})</span></span>
      </div>
    </div>
  );
}

/** Nến minh họa có mốc Spring: chỉ để trang trí, tọa độ vẽ tay. */
function CandleMini() {
  const bars: [number, number, number, number][] = [ // [mở, đóng, cao, thấp] theo tọa độ y (nhỏ là cao)
    [30, 38, 26, 42], [38, 44, 34, 48], [44, 40, 38, 50], [40, 47, 36, 52], [47, 58, 44, 66], [56, 46, 42, 60],
    [46, 40, 36, 48], [40, 34, 30, 44], [34, 26, 22, 38], [26, 20, 16, 30],
  ];
  return (
    <svg viewBox="0 0 220 72" className="h-[72px] w-full" role="img" aria-label="Biểu đồ nến minh họa có điểm Spring">
      {bars.map(([o, c, h, l], i) => {
        const x = 10 + i * 21;
        const up = c < o;
        return (
          <g key={i} className={up ? "fill-pos stroke-pos" : "fill-neg stroke-neg"}>
            <line x1={x + 4} x2={x + 4} y1={h} y2={l} strokeWidth={1.2} />
            <rect x={x} y={Math.min(o, c)} width={8} height={Math.max(2, Math.abs(o - c))} rx={1} />
          </g>
        );
      })}
      <line x1="0" x2="220" y1="52" y2="52" className="stroke-event" strokeDasharray="3 3" strokeWidth={1} />
      <circle cx={98} cy={66} r={4} className="fill-none stroke-event" strokeWidth={1.6} />
    </svg>
  );
}

function AnalysisMini() {
  const pills: [LucideIcon, string, string][] = [
    [FileText, "BCTC", `ROE ${fmtDec2(18.4)}%`], [Filter, "Lọc cổ phiếu", `${fmtInt(42)} mã đạt`],
    [ChartCandlestick, "Wyckoff", "Pha C · Spring"], [Bot, "AI Agent", "Diễn giải số liệu"],
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-[1.1fr_1fr]">
      <div className="rounded-xl border border-line bg-sunken p-3">
        <div className="mb-1 flex items-center justify-between text-xs"><span className="font-bold text-fg-2">Mã DEMO · 1D</span><DemoNote /></div>
        <CandleMini />
        <p className="mt-1 text-xs text-muted">Vạch vàng: hỗ trợ của trading range · Vòng tròn: Spring</p>
      </div>
      <ul className="grid grid-cols-2 gap-2">
        {pills.map(([Icon, title, sub]) => (
          <li key={title} className="rounded-xl border border-line bg-sunken p-2.5">
            <Icon className="size-4 text-path-2" aria-hidden="true" />
            <p className="mt-1.5 text-[13px] font-bold">{title}</p>
            <p className="text-xs text-muted tabular-nums">{sub}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PortfolioMini() {
  return (
    <div className="grid gap-2 rounded-xl border border-line bg-sunken p-3 text-[13px]">
      <div className="flex items-center justify-between"><ModeBadge mode="real" /><DemoNote /></div>
      {[["Chốt lãi", "+15%", "w-[72%]", "bg-pos", "text-pos"], ["Cắt lỗ", "-7%", "w-[18%]", "bg-neg", "text-neg"]].map(([label, v, w, bar, tx]) => (
        <div key={label}>
          <div className="flex justify-between"><span className="text-fg-2">HPG · {label}</span><span className={`font-mono font-semibold tabular-nums ${tx}`}>{v}</span></div>
          <div className="mt-1 h-1.5 rounded-full bg-line"><div className={`h-full rounded-full ${bar} ${w}`} /></div>
        </div>
      ))}
      <div className="flex flex-wrap gap-1.5 pt-1">
        <span className="inline-flex items-center gap-1 rounded-md bg-surface px-2 py-1 text-xs font-semibold"><Send className="size-3.5 text-attn" aria-hidden="true" />Telegram</span>
        <span className="inline-flex items-center gap-1 rounded-md bg-surface px-2 py-1 text-xs font-semibold"><Mail className="size-3.5 text-attn" aria-hidden="true" />Email</span>
      </div>
      <p className="border-t border-line pt-2 text-xs leading-snug text-muted"><b className="text-fg-2">DNSE:</b> đồng bộ danh mục chỉ đọc; đặt lệnh thật đang thử nghiệm nội bộ cho admin.</p>
    </div>
  );
}

function MarketMini() {
  return (
    <div className="rounded-xl border border-line bg-sunken p-3">
      <div className="flex items-baseline justify-between">
        <span className="text-xs font-bold text-fg-2">VN-Index</span><DemoNote />
      </div>
      <p className="mt-1 font-mono text-xl font-bold tabular-nums">{fmtDec2(1725.36)} <span className="text-sm text-pos">{fmtPct2(0.82)}</span></p>
      <svg viewBox="0 0 200 40" className="mt-1 h-10 w-full" aria-hidden="true">
        <polyline points="0,30 20,28 40,32 60,24 80,26 100,18 120,22 140,14 160,16 180,8 200,10" className="fill-none stroke-pos" strokeWidth={2} strokeLinejoin="round" />
      </svg>
      <p className="mt-2 flex items-center gap-1.5 border-t border-line pt-2 text-xs text-muted"><CalendarDays className="size-3.5" aria-hidden="true" />Lịch công bố: CPI, PMI, họp FOMC</p>
    </div>
  );
}

function KnowledgeMini() {
  const courses: [string, number][] = [["Nhập môn", 100], ["Phân tích cơ bản", 60], ["Wyckoff", 25]];
  return (
    <ul className="grid gap-2.5 rounded-xl border border-line bg-sunken p-3 text-[13px]">
      {courses.map(([name, pct]) => (
        <li key={name}>
          <div className="flex justify-between"><span className="font-semibold">{name}</span><span className="font-mono text-muted tabular-nums">{fmtInt(pct)}%</span></div>
          <div className="mt-1 h-1.5 rounded-full bg-line"><div className="h-full rounded-full bg-path-1" style={{ width: `${pct}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

function GamesMini() {
  const games: [LucideIcon, string, string][] = [
    [ChartCandlestick, "Đấu Trường Nến Mù", "Đọc nến, đấu 1v1"], [Sprout, "Bắt Nhịp Sóng Wyckoff", "Biểu đồ thật, ẩn mã"],
    [Globe, "Tín Hiệu Vĩ Mô", "Chuỗi truyền dẫn ngành"], [Target, "Bản Lĩnh Vào Lệnh", "ATO, liên tục, ATC"],
    [Trophy, "Giải đấu tháng", "Xếp hạng theo ROI"], [Users, "Giải nhóm", "Tự tạo, mời bạn bè"],
  ];
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {games.map(([Icon, name, note]) => (
        <li key={name} className="rounded-xl border border-line bg-sunken p-3">
          <span className="grid size-8 place-items-center rounded-lg bg-path-3-soft text-path-3"><Icon className="size-4" aria-hidden="true" /></span>
          <p className="mt-2 text-[13px] leading-snug font-bold">{name}</p>
          <p className="text-xs text-muted">{note}</p>
        </li>
      ))}
    </ul>
  );
}

interface Feature { topic: React.ComponentProps<typeof FeatureQuiz>["topic"]; icon: LucideIcon; tone: string; group: string; title: string; body: string; extra?: ReactNode; mini: ReactNode; link: [string, string] }

const FEATURES: Feature[] = [
  { icon: ChartCandlestick, tone: "text-attn", group: "Đầu tư giả lập", title: "Bảng giá, đặt lệnh, sổ lệnh như sàn thật",
    body: "Đặt lệnh bằng vốn ảo, theo dõi sổ lệnh, tài sản và lịch sử; lệnh khớp theo dữ liệu thị trường thật, có phí, thuế và T+2.",
    extra: <ModeBadge mode="paper" />, topic: "orders", mini: <PaperMini />, link: [TRIAL_START_HREF, "Chơi thử ngay, không cần đăng ký"] },
  { icon: Globe, tone: "text-path-1", group: "Tổng quan thị trường", title: "Trang Hôm nay cô đọng",
    body: "Diễn biến VN-Index và các chỉ số, vĩ mô Việt Nam và thế giới, lịch công bố số liệu quan trọng.",
    topic: "market", mini: <MarketMini />, link: [MARKET_HREF, "Xem Thị trường"] },
  { icon: BellRing, tone: "text-path-4", group: "Danh mục & Cảnh báo", title: "Quy tắc chốt lãi, cắt lỗ tự nhắc",
    body: "Theo dõi nắm giữ, đặt quy tắc và nhận cảnh báo tức thì qua Telegram, email. Tin nhắn không kèm số lượng hay giá vốn.",
    topic: "alerts", mini: <PortfolioMini />, link: [PORTFOLIO_HREF, "Xem Danh mục"] },
  { icon: Filter, tone: "text-path-2", group: "Phân tích đa chiều", title: "Bốn góc nhìn trên cùng một mã",
    body: "Phân tích cơ bản từ BCTC, bộ lọc cổ phiếu, phương pháp Wyckoff (sự kiện, pha, giai đoạn, độ tin cậy) và hỏi đáp AI Agent. Mọi con số do code tính, AI chỉ diễn giải.",
    topic: "analysis", mini: <AnalysisMini />, link: [SCREENER_HREF, "Mở Lọc cổ phiếu"] },
  { icon: BookOpen, tone: "text-path-1", group: "Kiến thức & Chứng nhận", title: "Học có cấu trúc, có kiểm chứng",
    body: "Nhập môn, Phân tích cơ bản, Wyckoff với quiz tương tác, bài tập và chứng nhận năng lực 3 cấp.",
    topic: "study", mini: <KnowledgeMini />, link: [courseHref("nhap-mon"), "Bắt đầu khóa Nhập môn"] },
  { icon: Gamepad2, tone: "text-path-3", group: "Thử thách & Sảnh Gieo Hạt", title: "Luyện phản xạ, thi đấu cùng bạn bè",
    body: "Mini-game luyện đọc biểu đồ và kỷ luật vào lệnh, giải đấu đầu tư giả lập xếp hạng theo tháng và giải nhóm do bạn tự tạo. Thưởng kỷ luật, không thưởng may mắn.",
    topic: "games", mini: <GamesMini />, link: [GAMES_HREF, "Vào Sảnh Gieo Hạt"] },
];

export function FeaturesBento() {
  const [active, setActive] = useState(0);
  useEffect(() => {
    function sync() {
      if (location.hash === "#thu-thach") setActive(FEATURES.findIndex(f => f.topic === "games"));
    }
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  function choose(index: number) {
    if (location.hash === "#thu-thach" && FEATURES[index].topic !== "games") {
      history.replaceState(history.state, "", "#tinh-nang");
    }
    setActive(index);
  }
  const swipe = useSwipe(active, FEATURES.length, choose);
  const rail = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const list = rail.current;
    const item = list?.children[active] as HTMLElement | undefined;
    if (list && item && list.scrollWidth > list.clientWidth) {
      list.scrollTo({ left: item.offsetLeft - (list.clientWidth - item.offsetWidth) / 2 });
    }
  }, [active]);
  const f = FEATURES[active];
  return (
    <section id="tinh-nang" aria-labelledby="tinh-nang-title" className="scroll-mt-20 bg-bg py-20 lg:py-28">
      <div className={WRAP}>
        <SectionHead id="tinh-nang-title" kicker="Tính năng" title="Sáu phân hệ, một hệ sinh thái"
          lead="Phương pháp Wyckoff là một trụ cột phân tích, đứng cạnh Phân tích cơ bản và AI Agent, giữa một nền tảng trọn vẹn từ học tới làm." />
        <div id="thu-thach" className={`${CARD} p2p-showcase grid grid-cols-1 scroll-mt-20 overflow-hidden md:grid-cols-[minmax(235px,29%)_1fr]`}>
          <div className="min-w-0 border-line bg-sunken/60 p-3 md:border-r md:p-4">
            <div ref={rail} className="p2p-rail relative flex gap-1 overflow-x-auto md:grid" role="group" aria-label="Chọn phân hệ">
              {FEATURES.map((item, i) => (
                <button type="button" key={item.topic} onClick={() => choose(i)} aria-pressed={active === i}
                  className={`flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-lg px-3 md:min-h-14 text-left text-sm font-semibold text-muted hover:text-fg aria-pressed:bg-path-4-soft aria-pressed:text-path-4 ${FOCUS}`}>
                  <item.icon className="size-5 shrink-0" />{item.group}
                </button>
              ))}
            </div>
          </div>
          <article key={f.topic} {...swipe} className="p2p-enter min-w-0 px-4 pb-4 md:p-7 lg:p-9">
            <div className="mb-3 flex items-center gap-3">
              <f.icon className={`hidden size-6 shrink-0 md:block ${f.tone}`} />
              <h3 aria-live="polite" className="text-lg font-bold leading-snug lg:text-2xl">{f.title}</h3>
              {f.extra}
            </div>
            <p className="mb-5 text-sm leading-relaxed text-muted lg:text-base">{f.body}</p>
            <div className="p2p-example">{f.mini}</div>
            <details className="mt-4 border-t border-line">
              <summary className={`cursor-pointer py-3 text-sm font-medium text-muted hover:text-fg ${FOCUS}`}>Thử sức với câu hỏi</summary>
              <FeatureQuiz topic={f.topic} />
            </details>
            <Link href={f.link[0]} className={`inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-semibold text-path-4 hover:underline sm:text-base ${FOCUS}`}>
              {f.link[1]}<ArrowRight className="size-4 shrink-0" aria-hidden="true" />
            </Link>
          </article>
        </div>
        <p className="mt-6 text-center text-sm text-muted">
          Lộ trình học của bạn nằm ở <Link href={JOURNEY_HREF} className={`font-semibold text-fg underline-offset-2 hover:underline ${FOCUS} rounded`}>Hành trình đầu tư</Link>; bảng giá vốn ảo ở <Link href={PAPER_BOARD_HREF} className={`font-semibold text-fg underline-offset-2 hover:underline ${FOCUS} rounded`}>Đầu tư giả lập</Link>.
        </p>
      </div>
    </section>
  );
}
