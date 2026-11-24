import { PaperAccountPicker } from "@/components/paper/PaperAccount";
import { PaperTabs } from "@/components/paper/PaperTabs";
import { TrialBar } from "@/components/trial/TrialBar";
import { getSession } from "@/lib/api";

/** Đầu tư giả lập (#85): ba tab Tổng quan, Sổ lệnh, Lịch sử; hàng tab nằm trên cả ba.
 *  Người chơi thử (#88): thêm hàng chào và nút Đăng ký ở góc phải phía trên.
 *  Ô chọn tài khoản (#86): Tập luyện hoặc tài khoản giải, chỉ hiện khi đã tham gia giải. */
export default async function PaperLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession().catch(() => null);
  const trial = session && !session.authenticated ? session.trial : null;
  return (
    <>
      {trial && <TrialBar name={trial.name} />}
      {!trial && <PaperAccountPicker />}
      <PaperTabs />
      {children}
    </>
  );
}
