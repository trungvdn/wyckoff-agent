import { PaperHeader } from "@/components/paper/PaperHeader";
import { PaperTabs } from "@/components/paper/PaperTabs";
import { PaperTabShell } from "@/components/paper/PaperTabShell";
import { PaperRealAccountFooter } from "@/components/referral/RealAccountEntry";
import { TrialBar } from "@/components/trial/TrialBar";
import { getPartners, getSession } from "@/lib/api";

/** Đầu tư giả lập (#85): hàng đầu trang (tiêu đề, ô tài khoản, Đặt lại vốn) rồi năm tab Bảng giá, Đặt lệnh, Sổ lệnh, Tài sản, Lịch sử.
 *  Người chơi thử (#88): thêm hàng chào và nút Đăng ký ở góc phải phía trên.
 *  Ô chọn tài khoản (#86): Tập luyện hoặc tài khoản giải, chỉ hiện khi đã tham gia giải. */
export default async function PaperLayout({ children }: { children: React.ReactNode }) {
  // Đối tác mở tài khoản thật (#87) tải cùng lúc ở server để lời mời có từ lần vẽ đầu (không đẩy hàng đầu trang);
  // người chơi thử bị API chặn (401) nên thành null
  const [session, partners] = await Promise.all([getSession().catch(() => null), getPartners().catch(() => null)]);
  const trial = session && !session.authenticated ? session.trial : null;
  const referral = trial ? null : partners;
  // `data-page-wide`: cả trang (tiêu đề, thanh tab, 5 tab) dùng trọn chiều ngang (app/globals.css); `contents` không thêm hộp
  return (
    <div data-page-wide className="contents">
      {trial && <TrialBar name={trial.name} />}
      <PaperHeader trial={!!trial} partners={referral}>
        <PaperTabs />
        <PaperTabShell>{children}</PaperTabShell>
      </PaperHeader>
      {/* Mở tài khoản thật (#87): không hiện với người chơi thử */}
      <PaperRealAccountFooter active={!trial} initial={referral} />
    </div>
  );
}
