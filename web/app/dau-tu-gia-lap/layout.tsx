import { PaperHeader } from "@/components/paper/PaperHeader";
import { PaperTabs } from "@/components/paper/PaperTabs";
import { PaperTabShell } from "@/components/paper/PaperTabShell";
import { TrialBar } from "@/components/trial/TrialBar";
import { getSession } from "@/lib/api";

/** Đầu tư giả lập (#85): hàng đầu trang (tiêu đề, ô tài khoản, Đặt lại vốn) rồi năm tab Bảng giá, Đặt lệnh, Sổ lệnh, Tài sản, Lịch sử.
 *  Người chơi thử (#88): thêm hàng chào và nút Đăng ký ở góc phải phía trên.
 *  Ô chọn tài khoản (#86): Tập luyện hoặc tài khoản giải, chỉ hiện khi đã tham gia giải. */
export default async function PaperLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession().catch(() => null);
  const trial = session && !session.authenticated ? session.trial : null;
  // `data-page-wide`: cả trang (tiêu đề, thanh tab, 5 tab) dùng trọn chiều ngang (app/globals.css); `contents` không thêm hộp
  return (
    <div data-page-wide className="contents">
      {trial && <TrialBar name={trial.name} />}
      <PaperHeader trial={!!trial}>
        <PaperTabs />
        <PaperTabShell>{children}</PaperTabShell>
      </PaperHeader>
    </div>
  );
}
