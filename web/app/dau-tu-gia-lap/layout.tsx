import { PaperHeader } from "@/components/paper/PaperHeader";
import { PaperFrame, PaperTabs } from "@/components/paper/PaperTabs";
import { PaperTabShell } from "@/components/paper/PaperTabShell";
import { PaperRealAccountFooter } from "@/components/referral/RealAccountEntry";
import { TrialBar } from "@/components/trial/TrialBar";
import { getPartners, getSession } from "@/lib/api";

/** Đầu tư giả lập (#85): hàng đầu trang (tiêu đề, ô tài khoản, Đặt lại vốn) rồi sáu tab Bảng giá, Đặt lệnh, Danh mục, Sổ lệnh, Tài sản, Lịch sử.
 *  Người chơi thử (#88): thêm hàng chào và nút Đăng ký ở góc phải phía trên.
 *  Ô chọn tài khoản (#86): Tập luyện hoặc tài khoản giải, chỉ hiện khi đã tham gia giải. */
export default async function PaperLayout({ children }: { children: React.ReactNode }) {
  // Đối tác mở tài khoản thật (#87) tải cùng lúc ở server để lời mời có từ lần vẽ đầu (không đẩy hàng đầu trang);
  // người chơi thử bị API chặn (401) nên thành null
  const [session, partners] = await Promise.all([getSession().catch(() => null), getPartners().catch(() => null)]);
  const trial = session && !session.authenticated ? session.trial : null;
  const referral = trial ? null : partners;
  // PaperFrame: Bảng giá tràn ngang, tab khác gọn trong khung căn giữa
  return (
    <PaperFrame>
      {trial && <TrialBar name={trial.name} />}
      <PaperHeader trial={!!trial} partners={referral}>
        <PaperTabs />
        <PaperTabShell>{children}</PaperTabShell>
      </PaperHeader>
      {/* Mở tài khoản thật (#87): không hiện với người chơi thử */}
      <PaperRealAccountFooter active={!trial} initial={referral} />
    </PaperFrame>
  );
}
