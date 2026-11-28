"use client";

// loading.tsx của các tab Đầu tư giả lập: quay lại tab đã xem (cùng tài khoản) thì hiện ngay bản đã tải
// (lib/paperTabCache.ts) trong lúc server tải số mới, trang không co lại thành vài dòng skeleton làm footer nhảy lên.
// Chưa có bản cache thì skeleton giữ chiều cao gần bằng nội dung thật.
import { SetStatus } from "@/components/layout/StatusContext";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { cachedPaperTab, type PaperTab } from "@/lib/paperTabCache";
import { usePaperAccount } from "./PaperAccount";
import { PaperAssetsView } from "./PaperAssetsView";
import { PaperBoardView } from "./PaperBoardView";
import { PaperHistoryView } from "./PaperHistoryView";
import { PaperOrdersView } from "./PaperOrdersView";
import { PaperOverviewView } from "./PaperOverviewView";

const STATUS: Record<PaperTab, string> = {
  board: "Đang tải bảng giá…",
  overview: "Đang tải tài khoản giả lập…",
  orders: "Đang tải sổ lệnh giả lập…",
  history: "Đang tải lịch sử giả lập…",
  assets: "Đang tải tài sản giả lập…",
};

function Cached({ tab, account }: { tab: PaperTab; account: string | null }) {
  if (tab === "board") {
    const d = cachedPaperTab("board", account);
    return d && <PaperBoardView initial={d} />;
  }
  if (tab === "overview") {
    const d = cachedPaperTab("overview", account);
    return d && <PaperOverviewView initial={d} />;
  }
  if (tab === "orders") {
    const d = cachedPaperTab("orders", account);
    return d && <PaperOrdersView initial={d} />;
  }
  if (tab === "assets") {
    const d = cachedPaperTab("assets", account);
    return d && <PaperAssetsView initial={d} />;
  }
  const d = cachedPaperTab("history", account);
  return d && <PaperHistoryView data={d} />;
}

export function PaperTabLoading({ tab }: { tab: PaperTab }) {
  const account = usePaperAccount();
  const cached = Cached({ tab, account });
  return (
    <>
      <SetStatus kind="loading" text={STATUS[tab]} />
      {cached ?? (
        <main aria-busy="true" className="flex min-h-[60vh] flex-col gap-4 sm:gap-5">
          <Card className="min-h-[60vh]"><Skeleton /><Skeleton /><Skeleton /></Card>
        </main>
      )}
    </>
  );
}
