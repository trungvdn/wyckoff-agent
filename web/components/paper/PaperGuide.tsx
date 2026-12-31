"use client";

// Hướng dẫn sử dụng Đầu tư giả lập: hộp hai cột (mục bên trái, các bước đánh số bên phải), dưới md mục thành hàng chip
// cuộn ngang. Tự mở một lần cho người mới (localStorage `has_seen_onboarding_guide`), mở lại bằng nút Hướng dẫn ở thanh
// tab. Video hướng dẫn (GuideVideo.tsx) mở từ chân hộp.
// Vốn, phí, thuế, T+2, Margin lấy từ `/api/paper` (không chép tham số config/paper.yaml hay bảng bước giá vào web,
// .claude/rules/money.md); giờ giao dịch, loại lệnh theo sàn theo docs/paper-trading.md.
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import {
  ArrowLeftRight, BookOpen, CandlestickChart, ChevronRight, CircleHelp, Gamepad2, GraduationCap, PlayCircle, Receipt, Rocket, Wallet, X,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { getContests, getPaper } from "@/lib/api";
import { fmtInt, fmtMoney, fmtRate } from "@/lib/format";
import { COURSE_HREF, GAMES_HREF } from "@/lib/market";
import { GuideVideoDialog } from "./GuideVideo";

const SEEN_KEY = "has_seen_onboarding_guide";
const AUTO_OPEN_MS = 500;

interface Step {
  title: string;
  body: ReactNode;
}

interface Section {
  id: string;
  label: string;
  icon: LucideIcon;
  intro: ReactNode;
  steps: Step[];
  /** Link ở cuối mục (ví dụ mở trang Khóa học) */
  link?: { href: string; label: string };
}

/** Con số của tài khoản ảo lấy từ `/api/paper` (config/paper.yaml, wyckoff/paper/margin.py); chưa tải thì `—`. */
interface GuideNumbers {
  capital: number;
  fee: number;
  tax: number;
  settleDays: number;
  settleTime: string;
  liquidity: number;
  maxOrders: number;
  marginRatio: number;
  marginRate: number;
  marginCall: number;
  marginForce: number;
  /** Số của thể lệ giải đấu từ `/api/contests`; null khi chưa tải được (phiên chơi thử không gọi được) */
  contest: { capital: number; minActive: number; lateJoin: number; freeze: number } | null;
}

// Đệm trong trang: mở lại hộp không tải lại, không chớp `—`
let numbersCache: GuideNumbers | null = null;

function useGuideNumbers(): GuideNumbers | null {
  const [n, setN] = useState<GuideNumbers | null>(numbersCache);
  useEffect(() => {
    if (numbersCache) return;
    const ctl = new AbortController();
    getPaper(ctl.signal)
      .then((d) => {
        numbersCache = {
          capital: d.config.capital_vnd,
          fee: d.config.fee_pct,
          tax: d.config.sell_tax_pct,
          settleDays: d.config.settle_days,
          settleTime: d.config.settle_time,
          liquidity: d.config.liquidity_pct,
          maxOrders: d.config.max_open_orders,
          marginRatio: d.margin.ratio_pct,
          marginRate: d.margin.rate_pct,
          marginCall: d.margin.call_pct,
          marginForce: d.margin.force_pct,
          contest: null,
        };
        setN(numbersCache);
        // Số của giải đấu tải riêng: lỗi (phiên chơi thử bị chặn) thì mục Giải đấu hiện `—`
        return getContests(ctl.signal).then((c) => {
          numbersCache = { ...numbersCache!, contest: { capital: c.capital_vnd, minActive: c.min_active_sessions, lateJoin: c.late_join_sessions, freeze: c.freeze_sessions } };
          setN(numbersCache);
        });
      })
      // Lỗi thì giữ `—`: hướng dẫn vẫn đọc được
      .catch(() => {});
    return () => ctl.abort();
  }, []);
  return n;
}

function buildSections(n: GuideNumbers | null): Section[] {
  const capital = fmtMoney(n?.capital);
  const t = n ? `T+${n.settleDays}` : "T+—";
  return [
  {
    id: "bat-dau",
    label: "Bắt đầu nhanh",
    icon: Rocket,
    intro: (
      <>
        Đầu tư giả lập cho bạn <strong className="text-fg">{capital} tiền ảo</strong> để thực hành mua bán cổ phiếu theo
        giá khớp thật của thị trường, <strong className="text-fg">không có rủi ro tài chính</strong>. Bạn làm quen cách đặt
        lệnh, bước giá, trần sàn và {t} trước khi đầu tư bằng tiền thật. Năm bước dưới đây là đủ để bắt đầu.
      </>
    ),
    steps: [
      { title: "Chọn mã ở Bảng giá", body: "Tab Bảng giá có giá các mã theo nhóm VN30, VN100, HOSE, UPCOM. Bấm một dòng để đưa mã đó sang form đặt lệnh." },
      { title: "Đặt lệnh đầu tiên", body: "Tab Đặt lệnh (mở bằng menu Đầu tư giả lập trên thanh menu): chọn Mua, nhập giá và khối lượng (bội số của 100), bấm Đặt lệnh, xem lại rồi xác nhận." },
      { title: "Theo dõi lệnh", body: "Tab Sổ lệnh liệt kê lệnh đang chờ, đã khớp, đã hủy. Lệnh LO đang chờ có nút Sửa và Hủy." },
      { title: "Xem kết quả", body: "Tab Tài sản vẽ tổng tài sản theo phiên so với VN-Index; tab Lịch sử ghi các lần chốt và lãi lỗ đã chốt. Sổ lệnh và Lịch sử tải được CSV để mở bằng Excel." },
      { title: "Làm lại từ đầu", body: `Nút Đặt lại vốn xóa lệnh và danh mục của tài khoản Tập luyện, cấp lại ${capital} tiền ảo.` },
    ],
  },
  {
    id: "bieu-do",
    label: "Xem biểu đồ & Bước giá",
    icon: CandlestickChart,
    intro: "Biểu đồ và Bước giá cho biết giá đang ở đâu so với tham chiếu, trần, sàn và lệnh mua bán đang diễn ra thế nào.",
    steps: [
      { title: "Biểu đồ nến", body: "Biểu đồ của mã đang chọn vẽ nến ngày, hai đường EMA và giá vốn nếu bạn đang giữ. Nhập giá ở phiếu lệnh thì có đường giá đặt: kéo đường này lên xuống để đổi giá. Nút Trần / TC / Sàn vẽ thêm ba mức giá của phiên." },
      {
        title: "Tham chiếu, Trần, Sàn",
        body: "Giá tham chiếu (vàng) là đóng cửa phiên trước. Trần, sàn tính từ tham chiếu theo biên độ của từng sàn và hiện ngay trên form đặt lệnh; giá đặt phải nằm trong khoảng này.",
      },
      {
        title: "Bước giá",
        body: "Cột Bước giá cạnh biểu đồ có 3 mức giá mua, bán tốt nhất kèm khối lượng. Bấm một mức giá để điền vào phiếu lệnh. Phía dưới là lệnh khớp theo thời gian hoặc theo mức giá; ngoài giờ giao dịch hiện ảnh chụp cuối phiên. Trên điện thoại, mở bằng tab Bước giá.",
      },
      { title: "Tra thuật ngữ", body: "Dấu (?) cạnh Loại lệnh, Sức mua, Khả dụng, Chờ về, Phong tỏa... giải thích nghĩa của từng ô. Rê chuột hoặc bấm để xem." },
    ],
  },
  {
    id: "dat-lenh",
    label: "Cách đặt lệnh Mua / Bán",
    icon: ArrowLeftRight,
    intro: "Lệnh giả lập đi qua cùng các kiểm tra như sàn thật, rồi khớp theo giá khớp thật của thị trường từ lúc bạn đặt.",
    steps: [
      { title: "Chọn loại lệnh", body: "LO (giới hạn) dùng mọi sàn. MTL (lệnh thị trường, trước gọi là MP) chỉ có ở HOSE, chỉ nhận trong đợt khớp lệnh liên tục tới 14:30, trừ nghỉ trưa. ATO, ATC cũng chỉ có ở HOSE; UPCOM chỉ có LO." },
      {
        title: "Nhập giá đúng bước giá",
        body: "Giá nhập theo nghìn đồng và phải đúng bước giá của sàn. Giá sai bước hoặc ngoài trần sàn thì form báo ngay trên nút Đặt lệnh.",
      },
      {
        title: "Lệnh thị trường MTL",
        body: "Không nhập giá: lệnh khớp theo giá thị trường đầu tiên sau lúc đặt. Phần chưa khớp chờ như lệnh LO, cao hơn (mua) hoặc thấp hơn (bán) giá đó một bước giá. Lệnh mua tạm giữ tiền theo giá trần, khớp xong phần thừa được trả lại. Muốn đổi thì hủy rồi đặt lại.",
      },
      { title: "Khối lượng lô 100", body: "Khối lượng là bội số của 100 cổ phiếu. Phiếu lệnh hiện giá trị lệnh, phí, tỷ trọng của mã sau khi mua và tiền lỗ nếu chốt ở mức bạn chọn." },
      {
        title: "Xác nhận lệnh",
        body: "Với lệnh Mua, bạn có thể chọn sẵn quy tắc Chốt lỗ, Chốt lãi theo % giá vốn. Bấm Đặt lệnh để xem lại tài khoản trước và sau lệnh, rồi bấm Xác nhận đặt lệnh.",
      },
      {
        title: "Lệnh khớp thế nào",
        body: `Lệnh chỉ khớp với giá thị trường sau lúc đặt, mỗi phút tối đa ${fmtRate(n?.liquidity)} khối lượng khớp thật. Lệnh có hiệu lực trong ngày: hết phiên chưa khớp thì phần còn lại hết hạn.`,
      },
    ],
  },
  {
    id: "danh-muc",
    label: "Quản lý danh mục & Sức mua",
    icon: Wallet,
    intro: "Danh mục và các số dư được tính lại từ lệnh khớp và sổ cái của tài khoản ảo, giống cách công ty chứng khoán hạch toán.",
    steps: [
      {
        title: "Sức mua",
        body: "Sức mua là tiền khả dụng: tiền mặt trừ phần đang phong tỏa cho lệnh mua chờ khớp, đã gồm tiền bán chờ về.",
      },
      {
        title: `Thanh toán ${t}`,
        body: `Cổ phiếu mua khớp ngày T về tài khoản lúc ${n?.settleTime ?? "—"} ngày ${t} (tính theo ngày giao dịch), từ đó mới bán được.`,
      },
      { title: "Giá vốn và lãi lỗ", body: "Giá vốn bình quân đã gồm phí mua. Lãi lỗ tạm tính theo giá đóng cửa gần nhất." },
      {
        title: "Quy tắc bán",
        body: "Gắn quy tắc Chốt lãi, Chốt lỗ cho từng mã đang giữ ở tab Quy tắc bán (hoặc khi đặt lệnh Bán, hoặc ngay sau lệnh Mua khớp). Quy tắc đạt thì danh mục hiện nhãn; hệ thống không tự bán, bạn tự đặt lệnh Bán.",
      },
      {
        title: "Margin",
        body: `Chỉ tài khoản Tập luyện, mã được cấp margin (rổ VN30): chọn Margin ở từng lệnh mua để vay ${fmtRate(n?.marginRatio)} giá trị lệnh, lãi ${fmtRate(n?.marginRate)}/năm. Tỷ lệ ký quỹ dưới ${fmtRate(n?.marginCall)} là Call margin, dưới ${fmtRate(n?.marginForce)} thì bị bán giải chấp sau phiên.`,
      },
    ],
  },
  {
    id: "quy-dinh",
    label: "Quy định & Phí giao dịch",
    icon: Receipt,
    intro: "Phí, thuế và giờ giao dịch mô phỏng theo thị trường Việt Nam để kết quả gần với đầu tư thật.",
    steps: [
      {
        title: "Phí và thuế",
        body: `Phí giao dịch ${fmtRate(n?.fee)} giá trị khớp mỗi chiều mua, bán. Thuế khi bán ${fmtRate(n?.tax)} giá trị bán.`,
      },
      {
        title: "Giờ giao dịch",
        body: "9:00 – 11:30 và 13:00 – 14:45 (UPCOM tới 15:00). Lệnh đặt sau giờ giao dịch hoặc ngày nghỉ thuộc phiên kế tiếp.",
      },
      {
        title: "Trần, sàn không còn đối ứng",
        body: "Phiên mà giá đứng ở trần cả ngày thì lệnh mua không khớp; đứng ở sàn cả ngày thì lệnh bán không khớp.",
      },
      { title: "Giới hạn lệnh", body: `Tối đa ${fmtInt(n?.maxOrders)} lệnh chờ khớp cùng lúc.` },
      { title: "Tiền ảo", body: "Tiền và cổ phiếu trong Đầu tư giả lập chỉ dùng để thực hành, không rút được và không đổi ra tiền thật." },
    ],
  },
  {
    id: "kien-thuc",
    label: "Kiến thức",
    icon: GraduationCap,
    intro: "Mục Kiến thức trên thanh menu gồm Khóa học và Hành trình đầu tư. Thực hành đi cùng kiến thức: bài học ngắn giúp bạn hiểu vì sao đặt lệnh, không chỉ cách đặt lệnh.",
    steps: [
      { title: "Nhập môn chứng khoán", body: "Bài học ngắn cho người mới: cổ phiếu, sàn giao dịch, lệnh, T+2 và những lỗi thường gặp." },
      { title: "Phân tích cơ bản doanh nghiệp", body: "Đọc chỉ số doanh nghiệp như EPS, P/E và báo cáo tài chính; tab Thực hành chấm câu hỏi trên số liệu thật của mã ví dụ." },
      { title: "Phương pháp Wyckoff", body: "Đọc hành vi giá và khối lượng qua các giai đoạn tích lũy, phân phối, kèm bài tập đánh dấu các sự kiện như SC, Spring, SOS trên biểu đồ thật." },
      { title: "Quiz sau mỗi bài", body: "Làm quiz để kiểm tra lại kiến thức; tiến độ học được lưu theo tài khoản." },
      { title: "Hành trình đầu tư", body: "5 chặng nhiệm vụ dựa trên việc học bài, làm quiz, theo dõi mã và đặt lệnh giả lập. Điểm XP và Ngọc chỉ để xem, không đổi ra gói hay tiền." },
    ],
    link: { href: COURSE_HREF, label: "Mở Khóa học" },
  },
  {
    id: "sanh-gieo-hat",
    label: "Sảnh gieo hạt",
    icon: Gamepad2,
    intro: "Mục Thử thách trên thanh menu mở Sảnh Gieo Hạt: nơi chơi trò chơi chứng khoán, đọc mẫu hình Wyckoff và tích Hạt Mầm. Trò chơi chỉ để luyện đọc thị trường, không phải khuyến nghị mua bán.",
    steps: [
      { title: "Năm tab", body: "Sảnh chơi (ruộng, nhiệm vụ, danh sách trò chơi), Bảng xếp hạng, Thi đấu, Đổi quà, Túi đồ." },
      {
        title: "Hạt Mầm",
        body: "Hạt Mầm là điểm kinh nghiệm dùng chung cho mọi trò, người mới nhận 50 hạt. Hạt chỉ tăng, được cộng khi chơi, làm nhiệm vụ, tưới cây và chốt phiếu dự đoán; cấp bậc tính theo tổng Hạt Mầm, từ Hạt Giống Mới Gieo tới Cổ Thụ Thị Trường. Giọt Sương là tài nguyên quý hiếm để đổi quà, chỉ nhận khi vượt Thử thách Thực chiến (Thử Thách Bản Lĩnh Vào Lệnh, Đấu Trường Nến Mù, Vòng Quay Khủng Hoảng, La Bàn Dòng Tiền), tối đa 3 mỗi ngày.",
      },
      {
        title: "Nhiệm vụ hằng ngày",
        body: "Mỗi ngày có 3 nhiệm vụ: chốt phiếu Dự Đoán Phiên Mai (+10 hạt), hoàn thành một lượt Bắt Nhịp Sóng (+15), phá một vụ án Thám Tử (+15). Làm xong bấm Nhận thưởng, mỗi nhiệm vụ một lần mỗi ngày.",
      },
      {
        title: "Bảng Vàng tuần",
        body: "Top 5 Hạt Mầm nhận từ thứ Hai. Quà khởi nghiệp và hạt từ tưới cây không tính vào bảng.",
      },
      {
        title: "Đổi quà",
        body: "Đổi Giọt Sương lấy món tiện ích, khung ảnh đại diện, danh hiệu, nền thẻ chia sẻ, đồ trang trí ruộng, áo dài cho nhân vật; bấm vào món để xem thử trước. Đặt một món làm mục tiêu để biết còn thiếu mấy giọt. Món đã đổi nằm trong Túi đồ. Đổi quà không trừ Hạt Mầm. Vật phẩm chỉ dùng trong trò chơi và giải đấu, không đổi ra gói hay tiền.",
      },
      {
        title: "Thi đấu",
        body: `Đấu trí bảng điện là giải đấu tháng ở trang Giải đấu, thi đấu bằng tài khoản giải ${fmtMoney(n?.contest?.capital)} riêng, không dùng Hạt Mầm; đổi sang tài khoản giải ở ô chọn tài khoản trên Đầu tư giả lập. Đăng ký mở 7 ngày trước phiên đầu, xếp hạng theo ROI sau mỗi phiên. Cần ít nhất ${fmtInt(n?.contest?.minActive)} phiên có lệnh khớp để nhận giải.`,
      },
    ],
    link: { href: GAMES_HREF, label: "Mở Sảnh Gieo Hạt" },
  },
  ];
}

/** Số mục cố định, không phụ thuộc con số đã tải */
const SECTION_COUNT = buildSections(null).length;

function readSeen(): boolean {
  try {
    return window.localStorage.getItem(SEEN_KEY) === "1";
  } catch {
    // Chế độ riêng tư, chặn lưu trữ: coi như đã xem để không tự mở mỗi lần tải trang
    return true;
  }
}

function markSeen() {
  try {
    window.localStorage.setItem(SEEN_KEY, "1");
  } catch {
    // Không lưu được thì lần sau có thể tự mở lại; không ảnh hưởng thao tác
  }
}

function GuideDialog({ onClose, onVideo }: { onClose: () => void; onVideo: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const numbers = useGuideNumbers();
  const sections = useMemo(() => buildSections(numbers), [numbers]);
  const section = sections[index];
  const last = index === SECTION_COUNT - 1;

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  // Đổi mục thì cuộn nội dung về đầu; dưới md đưa chip đang chọn vào tầm nhìn của hàng chip
  useEffect(() => {
    contentRef.current?.scrollTo({ top: 0 });
    ref.current?.querySelector("nav [aria-current]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [index]);

  const onBackdrop = (e: MouseEvent<HTMLDialogElement>) => {
    if (e.target === e.currentTarget) ref.current?.close();
  };
  const close = () => ref.current?.close();

  return (
    <dialog
      ref={ref}
      aria-labelledby="paper-guide-title"
      aria-describedby="paper-guide-desc"
      onClose={onClose}
      onClick={onBackdrop}
      className="m-auto h-[min(42rem,calc(100dvh-32px))] w-full max-w-[min(64rem,calc(100vw-32px))] overflow-hidden rounded-2xl border border-line bg-surface p-0 text-sm text-fg shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-[2px] open:flex open:flex-col"
    >
      {/* Đầu hộp */}
      <div className="flex shrink-0 items-center gap-3 border-b border-line px-4 py-3 sm:px-5 sm:py-4">
        <span aria-hidden="true" className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-pos-soft text-pos ring-1 ring-pos-dim">
          <CircleHelp className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="paper-guide-title" className="m-0 text-base font-semibold sm:text-lg">Hướng dẫn sử dụng</h2>
          <p id="paper-guide-desc" className="m-0 truncate text-xs text-muted sm:text-sm">
            Làm quen với nền tảng giao dịch chứng khoán giả lập
          </p>
        </div>
        <button
          type="button"
          aria-label="Đóng hướng dẫn"
          onClick={close}
          className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line-strong text-muted transition-colors hover:border-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-pos"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
      </div>

      <div className="flex min-h-0 flex-1 max-md:flex-col">
        {/* Mục: cột trái từ md, hàng chip cuộn ngang dưới md */}
        <nav
          aria-label="Mục hướng dẫn"
          className="shrink-0 border-line bg-sunken md:w-64 md:overflow-y-auto md:border-r md:p-3 max-md:overflow-x-auto max-md:border-b max-md:px-3 max-md:py-2"
        >
          <ul className="m-0 flex list-none gap-1 p-0 md:flex-col max-md:w-max">
            {sections.map((s, i) => {
              const Icon = s.icon;
              const active = i === index;
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    aria-current={active ? "step" : undefined}
                    onClick={() => setIndex(i)}
                    className={cx(
                      "flex w-full cursor-pointer items-center gap-3 rounded-lg border px-2.5 py-2 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-pos max-md:whitespace-nowrap max-md:py-1.5",
                      active
                        ? "border-pos-dim bg-pos-soft font-semibold text-fg"
                        : "border-transparent text-fg-2 hover:bg-raised hover:text-fg",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cx(
                        "inline-flex size-8 shrink-0 items-center justify-center rounded-md max-md:size-6",
                        active ? "bg-pos text-on-pos" : "bg-raised text-muted",
                      )}
                    >
                      <Icon className="size-4 max-md:size-3.5" />
                    </span>
                    {s.label}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Nội dung mục */}
        <div ref={contentRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          <div className="flex items-start gap-4">
            <span aria-hidden="true" className="inline-flex size-12 shrink-0 items-center justify-center rounded-xl bg-raised text-pos ring-1 ring-line-strong max-sm:hidden">
              <section.icon className="size-6" />
            </span>
            <div className="min-w-0">
              <p className="m-0 font-mono text-xs font-semibold tracking-wider text-pos tabular-nums">
                MỤC {index + 1} / {SECTION_COUNT}
              </p>
              <h3 className="m-0 mt-0.5 text-lg font-semibold sm:text-xl">{section.label}</h3>
              <p className="m-0 mt-1.5 leading-relaxed text-fg-2">{section.intro}</p>
            </div>
          </div>

          <ol className="m-0 mt-5 flex list-none flex-col gap-3 p-0">
            {section.steps.map((st, i) => (
              <li key={st.title} className="flex gap-3 rounded-xl border border-line bg-raised/40 px-3.5 py-3 transition-colors hover:border-line-strong">
                <span aria-hidden="true" className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-pos-soft font-mono text-sm font-semibold text-pos ring-1 ring-pos-dim tabular-nums">
                  {i + 1}
                </span>
                <div className="min-w-0">
                  <p className="m-0 font-semibold text-fg">{st.title}</p>
                  <p className="m-0 mt-0.5 leading-relaxed text-fg-2">{st.body}</p>
                </div>
              </li>
            ))}
          </ol>

          {section.link && (
            <Link
              href={section.link.href}
              onClick={close}
              className="mt-4 inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-line-strong px-3 text-sm font-medium text-pos transition-colors hover:border-pos focus-visible:outline-2 focus-visible:outline-pos"
            >
              {section.link.label}
              <ChevronRight aria-hidden="true" className="size-4" />
            </Link>
          )}
        </div>
      </div>

      {/* Chân hộp */}
      <div className="flex shrink-0 items-center gap-2 border-t border-line px-4 py-3 sm:px-5">
        <button
          type="button"
          onClick={onVideo}
          className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-fg-2 transition-colors hover:text-pos focus-visible:outline-2 focus-visible:outline-pos"
        >
          <PlayCircle aria-hidden="true" className="size-4" />
          {/* Dưới sm chỉ icon để hai nút bên phải vừa một hàng ở khổ 375px */}
          <span className="max-sm:sr-only">Xem video hướng dẫn</span>
        </button>
        <div className="ml-auto flex items-center gap-2">
          {!last && (
            <Button variant="ghost" onClick={() => setIndex((i) => i + 1)} className="inline-flex h-10 items-center gap-1 px-3 max-sm:px-2.5">
              Tiếp theo
              <ChevronRight aria-hidden="true" className="size-4" />
            </Button>
          )}
          <Button onClick={close} className="h-10 px-4 max-sm:px-3">
            <span className="max-sm:hidden">Bắt đầu giao dịch ngay</span>
            <span className="sm:hidden">Bắt đầu ngay</span>
          </Button>
        </div>
      </div>
    </dialog>
  );
}

/** Tham số URL buộc mở hướng dẫn dù đã xem: trang Kích hoạt (#98) chuyển tới đây sau khi người dùng mới vào hệ thống */
export const GUIDE_PARAM = "huong-dan";

/** Có tham số `huong-dan` thì bỏ khỏi URL (tải lại trang không mở lại) và trả true */
function takeGuideParam(): boolean {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(GUIDE_PARAM)) return false;
  url.searchParams.delete(GUIDE_PARAM);
  window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  return true;
}

/**
 * Nút "Hướng dẫn" ở thanh tab Đầu tư giả lập. Lần đầu vào trang (chưa có `has_seen_onboarding_guide`) hoặc URL có
 * `?huong-dan=1` (vừa kích hoạt tài khoản, #98) thì tự mở sau 500ms; đóng bằng cách nào cũng ghi đã xem. Hộp và video
 * chỉ nằm trong cây khi đang mở.
 */
export function PaperGuideButton() {
  const [open, setOpen] = useState<"guide" | "video" | null>(null);
  // Đọc tham số một lần: effect có thể chạy lại (Strict Mode) khi URL đã bỏ tham số
  const forced = useRef<boolean | null>(null);

  useEffect(() => {
    if (forced.current === null) forced.current = takeGuideParam();
    if (!forced.current && readSeen()) return;
    const t = window.setTimeout(() => setOpen((cur) => cur ?? "guide"), AUTO_OPEN_MS);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen("guide")}
        aria-haspopup="dialog"
        title="Hướng dẫn"
        // Nằm ở thanh công cụ Bảng giá, cạnh ô tìm mã; dưới md chỉ hiện icon
        className="relative inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-line-strong px-3 text-sm font-medium text-fg-2 transition-colors before:absolute before:-inset-1.5 before:content-[''] hover:border-pos hover:text-pos focus-visible:outline-2 focus-visible:outline-pos max-md:w-10 max-md:justify-center max-md:px-0 max-sm:h-10"
      >
        <BookOpen aria-hidden="true" className="size-4" />
        <span className="max-md:sr-only">Hướng dẫn</span>
      </button>
      {open === "guide" && (
        <GuideDialog
          onClose={() => {
            markSeen();
            // onClose của <dialog> chạy cả khi chuyển sang video: chỉ về null nếu vẫn đang ở hướng dẫn
            setOpen((cur) => (cur === "guide" ? null : cur));
          }}
          onVideo={() => {
            markSeen();
            setOpen("video");
          }}
        />
      )}
      {open === "video" && <GuideVideoDialog onClose={() => setOpen(null)} />}
    </>
  );
}
