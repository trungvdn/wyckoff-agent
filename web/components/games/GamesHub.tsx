// Trang Trò chơi (#103): 5 trò chơi chứng khoán của Mamola. Đấu trí bảng điện là giải đấu đầu tư giả lập (#86, #102)
// ở /giai-dau; Bắt Nhịp Sóng Wyckoff chạy ở trình duyệt; ba trò còn lại đang thiết kế (docs/games.md).
import { ChartCandlestick, Gauge, LifeBuoy, Search, Trophy, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { cx } from "@/components/ui/Card";
import { CONTESTS_HREF, REPLAY_GAME_HREF } from "@/lib/market";

type Game = { name: string; tagline: string; body: string; icon: LucideIcon; href?: string; tone: string };

const GAMES: Game[] = [
  {
    name: "Đấu trí bảng điện",
    tagline: "Giải tháng và giải nhóm",
    body: "Đặt lệnh giả lập trên giá thật, xếp hạng sau mỗi phiên theo lợi nhuận hoặc Mamola Score cùng bạn bè.",
    icon: Trophy,
    href: CONTESTS_HREF,
    tone: "bg-event-soft text-event",
  },
  {
    name: "Bắt Nhịp Sóng Wyckoff",
    tagline: "Chart Replay Challenge",
    body: "Xem 35 phiên nến của một mã ẩn tên, chọn Mua, Đứng ngoài hay Bán trong 20 giây rồi tua nến xem giá chạy thật.",
    icon: ChartCandlestick,
    href: REPLAY_GAME_HREF,
    tone: "bg-pos-soft text-pos",
  },
  {
    name: "Thám tử Composite Man",
    tagline: "Truy dấu dòng tiền lớn",
    body: "Đánh dấu SC, AR, ST, Spring theo đúng thứ tự trên biểu đồ trước khi hết giờ, đối chiếu với engine Wyckoff.",
    icon: Search,
    tone: "bg-raised text-muted",
  },
  {
    name: "Đọc vị dòng tiền",
    tagline: "Chỉ có khối lượng",
    body: "Giá bị che, chỉ thấy khối lượng và biên độ nến: đoán phiên tiếp theo cung hay cầu thắng thế.",
    icon: Gauge,
    tone: "bg-raised text-muted",
  },
  {
    name: "Giữ vững tay chèo",
    tagline: "Thử thách kỷ luật",
    body: "Đặt điểm cắt lỗ và chốt lãi trước khi tua nến, xem quy tắc tự đặt có giữ được tài khoản qua cơn sóng.",
    icon: LifeBuoy,
    tone: "bg-raised text-muted",
  },
];

export function GamesHub() {
  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 max-w-[720px] text-sm text-fg-2">
        Luyện đọc thị trường bằng trò chơi ngắn: không dùng tiền thật, không khuyến nghị mua bán, chỉ rèn mắt nhìn cung cầu
        và kỷ luật theo phương pháp Wyckoff.
      </p>
      <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 wide:grid-cols-3">
        {GAMES.map((g, i) => <GameCard key={g.name} game={g} index={i + 1} />)}
      </ul>
    </div>
  );
}

function GameCard({ game: g, index }: { game: Game; index: number }) {
  const Icon = g.icon;
  const open = !!g.href;
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <span className={cx("grid size-11 shrink-0 place-items-center rounded-xl", g.tone)}><Icon className="size-5" aria-hidden /></span>
        <span className={cx("rounded-full px-2 py-0.5 text-[11px] font-semibold", open ? "bg-pos-soft text-pos" : "bg-raised text-soon")}>
          {open ? "Đang mở" : "Sắp ra mắt"}
        </span>
      </div>
      <div className="flex flex-col gap-0.5">
        <p className="m-0 text-xs text-faint">Trò chơi {index}</p>
        <h2 className={cx("m-0 text-base font-bold", open ? "text-fg" : "text-fg-2")}>{g.name}</h2>
        <p className="m-0 text-xs font-medium text-muted">{g.tagline}</p>
      </div>
      <p className="m-0 text-sm leading-relaxed text-fg-2">{g.body}</p>
      {open && <span className="mt-auto text-sm font-semibold text-pos">Vào chơi →</span>}
    </>
  );
  const cls = "flex h-full flex-col gap-3 rounded-lg border p-4 sm:p-5";
  return (
    <li>
      {open ? (
        <Link href={g.href!} className={cx(cls, "border-line bg-surface transition-colors hover:border-pos-dim")}>{body}</Link>
      ) : (
        <div className={cx(cls, "border-dashed border-line bg-surface/60")} aria-disabled="true">{body}</div>
      )}
    </li>
  );
}
