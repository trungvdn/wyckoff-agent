// Trang Trò chơi (#103): 9 trò chơi chứng khoán của Mamola. Đấu trí bảng điện là giải đấu đầu tư giả lập (#86, #102)
// ở /giai-dau; Bắt Nhịp Sóng Wyckoff, Thám Tử Báo Cáo Tài Chính, Đấu Trường Nến Mù chạy ở trình duyệt; Dự Đoán Phiên Mai lưu phiếu ở server; Vòng Quay Khủng Hoảng tính NAV ở server; ba trò còn lại đang thiết kế (docs/games.md).
import { Bot, CalendarCheck, CalendarRange, RefreshCcw, ChartCandlestick, Clock, FileSearch, Gauge, LifeBuoy, Search, Sprout, Swords, Trophy, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { cx } from "@/components/ui/Card";
import { CONTESTS_HREF, CYCLE_GAME_HREF, DUEL_GAME_HREF, PULSE_GAME_HREF, REDFLAG_GAME_HREF, REPLAY_GAME_HREF } from "@/lib/market";
import { GamePreview, type PreviewKind } from "./GamePreviews";

// Khung hình xem trước dùng chung cho thẻ đang mở và thẻ sắp ra mắt: thấp ở màn rộng để thông tin, nút chơi lên cao.
const PREVIEW_BOX = "relative aspect-[32/15] w-full overflow-hidden border-b border-line lg:aspect-[73/15]";

type Game = {
  name: string; tagline: string; body: string; icon: LucideIcon; href?: string; tone: string;
  preview: PreviewKind; cta: string; meta: { icon: LucideIcon; text: string }[]; skill: string;
};

const GAMES: Game[] = [
  {
    name: "Đấu trí bảng điện",
    tagline: "Giải tháng và giải nhóm",
    body: "Đặt lệnh giả lập trên giá thật, xếp hạng sau mỗi phiên theo lợi nhuận hoặc Mamola Score cùng bạn bè.",
    icon: Trophy,
    href: CONTESTS_HREF,
    tone: "bg-event-soft text-event",
    preview: "contest",
    cta: "Xem các giải",
    meta: [{ icon: Clock, text: "Theo tháng" }, { icon: Users, text: "Thi đấu cùng bạn bè" }],
    skill: "Quản trị danh mục",
  },
  {
    name: "Bắt Nhịp Sóng Wyckoff",
    tagline: "Chart Replay Challenge",
    body: "Xem 35 phiên nến của một mã ẩn tên, chọn Mua, Đứng ngoài hay Bán trong 20 giây rồi tua nến xem giá chạy thật.",
    icon: ChartCandlestick,
    href: REPLAY_GAME_HREF,
    tone: "bg-pos-soft text-pos",
    preview: "replay",
    cta: "Vào chơi",
    meta: [{ icon: Clock, text: "20 giây mỗi lượt" }, { icon: Users, text: "Chơi một mình" }],
    skill: "Đọc biểu đồ nến",
  },
  {
    name: "Thám Tử Báo Cáo Tài Chính",
    tagline: "Financial Red-Flag Hunter",
    body: "Soi bảng số liệu 4 quý và biểu đồ của doanh nghiệp bí ẩn, khoanh vùng điểm mù tài chính lớn nhất trong 45 giây.",
    icon: FileSearch,
    href: REDFLAG_GAME_HREF,
    tone: "bg-medal-gold/15 text-medal-gold",
    preview: "redflag",
    cta: "Mở hồ sơ",
    meta: [{ icon: Clock, text: "45 giây mỗi vụ" }, { icon: Users, text: "Chơi một mình" }],
    skill: "Đọc báo cáo tài chính",
  },
  {
    name: "Đấu Trường Nến Mù",
    tagline: "Đấu 1v1 với bot",
    body: "Cùng biểu đồ ẩn danh, cùng 100 triệu: 60 nến chạy mỗi giây một nến, 3 lượt Mua, 3 lượt Bán. Ai giữ tài sản cao hơn thì thắng.",
    icon: Swords,
    href: DUEL_GAME_HREF,
    tone: "bg-game-accent/15 text-game-accent",
    preview: "duel",
    cta: "Vào đấu",
    meta: [{ icon: Clock, text: "60 giây mỗi trận" }, { icon: Bot, text: "3 đối thủ AI" }],
    skill: "Phản xạ và kỷ luật",
  },
  {
    name: "Dự Đoán Phiên Mai",
    tagline: "Daily Market Pulse",
    body: "Mỗi tối 3 câu dự đoán phiên mai: VN-Index, nhóm ngành hút tiền, thanh khoản HOSE. Chốt sổ 08:45, chấm sau giờ đóng cửa.",
    icon: Sprout,
    href: PULSE_GAME_HREF,
    tone: "bg-medal-gold/15 text-medal-gold",
    preview: "pulse",
    cta: "Gieo hạt",
    meta: [{ icon: CalendarCheck, text: "Mỗi phiên một phiếu" }, { icon: Users, text: "Bảng xếp hạng tuần" }],
    skill: "Đọc nhịp thị trường",
  },
  {
    name: "Vòng Quay Khủng Hoảng",
    tagline: "Market Cycle Survivor",
    body: "Làm giám đốc quỹ 1 tỷ đồng qua 8 quý: đọc bản tin vĩ mô, chia vốn vào cổ phiếu, vàng, tiền mặt để sống sót qua cả chu kỳ.",
    icon: RefreshCcw,
    href: CYCLE_GAME_HREF,
    tone: "bg-game-accent/15 text-game-accent",
    preview: "cycle",
    cta: "Bắt đầu chu kỳ",
    meta: [{ icon: CalendarRange, text: "8 quý mỗi ván" }, { icon: Users, text: "Chơi một mình" }],
    skill: "Phân bổ tài sản",
  },
  {
    name: "Thám tử Composite Man",
    tagline: "Truy dấu dòng tiền lớn",
    body: "Đánh dấu SC, AR, ST, Spring theo đúng thứ tự trên biểu đồ trước khi hết giờ, đối chiếu với engine Wyckoff.",
    icon: Search,
    tone: "bg-raised text-muted",
    preview: "detective",
    cta: "",
    meta: [],
    skill: "Nhận diện sự kiện",
  },
  {
    name: "Đọc vị dòng tiền",
    tagline: "Chỉ có khối lượng",
    body: "Giá bị che, chỉ thấy khối lượng và biên độ nến: đoán phiên tiếp theo cung hay cầu thắng thế.",
    icon: Gauge,
    tone: "bg-raised text-muted",
    preview: "volume",
    cta: "",
    meta: [],
    skill: "Cung và cầu",
  },
  {
    name: "Giữ vững tay chèo",
    tagline: "Thử thách kỷ luật",
    body: "Đặt điểm cắt lỗ và chốt lãi trước khi tua nến, xem quy tắc tự đặt có giữ được tài khoản qua cơn sóng.",
    icon: LifeBuoy,
    tone: "bg-raised text-muted",
    preview: "discipline",
    cta: "",
    meta: [],
    skill: "Kỷ luật giao dịch",
  },
];

export function GamesHub() {
  const open = GAMES.filter((g) => g.href);
  const soon = GAMES.filter((g) => !g.href);
  return (
    <div className="flex flex-col gap-6">
      <p className="m-0 max-w-[720px] text-sm text-fg-2">
        Luyện đọc thị trường bằng trò chơi ngắn: không dùng tiền thật, không khuyến nghị mua bán, chỉ rèn mắt nhìn cung cầu
        và kỷ luật theo phương pháp Wyckoff.
      </p>

      <section aria-labelledby="games-open" className="flex flex-col gap-3">
        <SectionTitle id="games-open" label="Chơi ngay" count={open.length} tone="text-pos" />
        <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 md:grid-cols-2 xl:grid-cols-3">
          {open.map((g) => <OpenCard key={g.name} game={g} />)}
        </ul>
      </section>

      <section aria-labelledby="games-soon" className="flex flex-col gap-3">
        <SectionTitle id="games-soon" label="Sắp ra mắt" count={soon.length} tone="text-soon" />
        <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 md:grid-cols-3">
          {soon.map((g) => <SoonCard key={g.name} game={g} />)}
        </ul>
      </section>
    </div>
  );
}

function SectionTitle({ id, label, count, tone }: { id: string; label: string; count: number; tone: string }) {
  return (
    <h2 id={id} className="m-0 flex items-center gap-2 text-sm font-semibold text-fg">
      <span className={cx("size-2 rounded-full bg-current", tone)} aria-hidden />
      {label}
      <span className="rounded-full bg-raised px-2 py-0.5 text-[11px] font-medium text-muted">{count}</span>
    </h2>
  );
}

function OpenCard({ game: g }: { game: Game }) {
  const Icon = g.icon;
  return (
    <li>
      <Link
        href={g.href!}
        className="group flex h-full flex-col overflow-hidden rounded-xl border border-line bg-surface transition-colors hover:border-pos-dim focus-visible:outline-2 focus-visible:outline-pos"
      >
        <div className={PREVIEW_BOX}>
          <GamePreview kind={g.preview} />
          <span className="absolute left-2.5 top-2.5 rounded-full bg-pos-soft px-2 py-0.5 text-[11px] font-semibold text-pos">Đang mở</span>
        </div>
        <div className="flex flex-1 flex-col gap-2 px-3.5 py-3 sm:px-4">
          <div className="flex items-center gap-3">
            <span className={cx("grid size-9 shrink-0 place-items-center rounded-lg", g.tone)}><Icon className="size-4.5" aria-hidden /></span>
            <div className="min-w-0">
              <h3 className="m-0 text-base font-bold text-fg">{g.name}</h3>
              <p className="m-0 text-xs font-medium text-muted">{g.tagline}</p>
            </div>
          </div>
          <p className="m-0 text-sm leading-relaxed text-fg-2">{g.body}</p>
          <ul className="m-0 flex list-none flex-wrap gap-x-3.5 gap-y-1 p-0 text-xs text-muted">
            {g.meta.map((m) => {
              const MI = m.icon;
              return <li key={m.text} className="inline-flex items-center gap-1.5"><MI className="size-3.5" aria-hidden />{m.text}</li>;
            })}
          </ul>
          <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-2">
            <span className="text-xs text-faint">Rèn: <span className="text-fg-2">{g.skill}</span></span>
            <span className="shrink-0 rounded-lg bg-pos px-3 py-1.5 text-sm font-semibold text-on-pos transition-colors group-hover:bg-pos-hover">{g.cta} →</span>
          </div>
        </div>
      </Link>
    </li>
  );
}

function SoonCard({ game: g }: { game: Game }) {
  const Icon = g.icon;
  return (
    <li>
      <div className="flex h-full flex-col overflow-hidden rounded-xl border border-dashed border-line bg-surface/60" aria-disabled="true">
        <div className={cx(PREVIEW_BOX, "border-dashed opacity-60 saturate-50")}>
          <GamePreview kind={g.preview} />
          <span className="absolute left-2.5 top-2.5 rounded-full bg-raised px-2 py-0.5 text-[11px] font-semibold text-soon">Sắp ra mắt</span>
        </div>
        <div className="flex flex-1 flex-col gap-1.5 px-3.5 py-3 sm:px-4">
          <div className="flex items-center gap-2.5">
            <span className={cx("grid size-8 shrink-0 place-items-center rounded-lg", g.tone)}><Icon className="size-4" aria-hidden /></span>
            <div className="min-w-0">
              <h3 className="m-0 text-sm font-bold text-fg-2">{g.name}</h3>
              <p className="m-0 text-xs text-muted">{g.tagline}</p>
            </div>
          </div>
          <p className="m-0 text-xs leading-relaxed text-muted">{g.body}</p>
          <p className="m-0 mt-auto pt-1 text-xs text-faint">Rèn: <span className="text-fg-2">{g.skill}</span></p>
        </div>
      </div>
    </li>
  );
}
