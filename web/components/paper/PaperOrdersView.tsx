"use client";

// Tab Sổ lệnh của Đầu tư giả lập (#85): mọi lệnh của tài khoản ảo hiện tại, lọc theo trạng thái, hủy lệnh chờ.
import { useEffect, useRef, useState } from "react";
import { MamMascot } from "@/components/common/MamMascot";
import { ExportLink } from "@/components/forward/ForwardTestView";
import { errMessage } from "@/components/portfolio/OrderTicket";
import { Card, Eyebrow, cx } from "@/components/ui/Card";
import { PAPER_EXPORT_ORDERS, cancelPaperOrder, getPaperOrders, withPaperAccount } from "@/lib/api";
import { rememberPaperTab } from "@/lib/paperTabCache";
import type { PaperOrder } from "@/lib/types";
import { usePaperAccount } from "./PaperAccount";
import { OrderRows } from "./PaperOverviewView";
import { usePaperTabActivated } from "./PaperTabShell";

const FILTERS = [
  { id: "all", label: "Tất cả" },
  { id: "open", label: "Chờ khớp" },
  { id: "done", label: "Đã đóng" },
] as const;

export function PaperOrdersView({ initial }: { initial: PaperOrder[] }) {
  const account = usePaperAccount();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const [orders, setOrders] = useState(initial);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  // Bản cho loading.tsx khi quay lại tab (lib/paperTabCache.ts): chỉ danh sách đầy đủ, không lưu bản đã lọc
  useEffect(() => { if (filter === "all") rememberPaperTab("orders", account, orders); }, [orders, filter, account]);

  // Quay lại tab (PaperTabShell giữ sống) thì tải lại; lần đầu đã có dữ liệu từ server, đổi tài khoản thì tải lại
  usePaperTabActivated("orders", () => setTick((t) => t + 1));
  const loaded = useRef({ filter, tick, account });
  useEffect(() => {
    const l = loaded.current;
    if (l.filter === filter && l.tick === tick && l.account === account) return;
    loaded.current = { filter, tick, account };
    const ctrl = new AbortController();
    getPaperOrders(filter, ctrl.signal, account).then((r) => setOrders(r.orders)).catch((err: unknown) => {
      if (!(err instanceof Error && err.name === "AbortError")) setError(errMessage(err, "Không tải được sổ lệnh.").message);
    });
    return () => ctrl.abort();
  }, [filter, tick, account]);

  async function cancel(o: PaperOrder) {
    setBusy(o.id);
    setError(null);
    try {
      await cancelPaperOrder(o.id);
      setTick((t) => t + 1);
    } catch (err) {
      setError(errMessage(err, "Không hủy được lệnh.").message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <main className="flex flex-col gap-4 sm:gap-5">
      <Card labelledBy="paper-orders-h">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Eyebrow id="paper-orders-h">Sổ lệnh giả lập</Eyebrow>
          <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Lọc theo trạng thái" className="flex gap-1">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={cx("h-9 cursor-pointer rounded-md border px-3 text-[13px] transition-colors",
                  filter === f.id ? "border-pos bg-pos-soft font-semibold text-pos-hover" : "border-line-strong text-fg-2 hover:border-muted")}
              >
                {f.label}
              </button>
            ))}
          </div>
          <ExportLink compact href={withPaperAccount(PAPER_EXPORT_ORDERS, account)} title="Tải mọi lệnh của tài khoản ảo hiện tại, dạng CSV" />
          </div>
        </div>
        {error && <p role="alert" className="m-0 text-sm text-neg">{error}</p>}
        {orders.length === 0 && filter === "all" ? (
          <div className="flex flex-col items-center gap-2 py-8 text-center">
            <MamMascot size="lg" />
            <p className="m-0 text-base font-semibold text-fg">Chưa có lệnh giả lập nào</p>
            <p className="m-0 max-w-[420px] text-sm text-muted">Đặt lệnh đầu tiên ở tab Đặt lệnh. Mọi lệnh của tài khoản ảo này sẽ hiện ở đây, kể cả lệnh đã hủy hay hết hạn.</p>
          </div>
        ) : (
          <OrderRows orders={orders} onCancel={cancel} onModified={() => setTick((t) => t + 1)} account={account} busy={busy} />
        )}
        <p className="m-0 text-xs text-muted">Lệnh là lệnh trong ngày: phần chưa khớp hết hạn cuối phiên và được mở phong tỏa sau khi khớp (khoảng 15:10).</p>
      </Card>
    </main>
  );
}
