"use client";

// Phần lưu và báo tin của khung Kế hoạch của bạn: ba công tắc, trạng thái ở lần kiểm gần nhất, nút lưu và xóa. Kế hoạch lưu
// theo tài khoản (`/api/analysis/{mã}/plan`), không gồm vốn.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { Toggle } from "@/components/ui/Toggle";
import { ApiError, deleteReadingPlan, saveReadingPlan } from "@/lib/api";
import { fmtDate, fmtPrice } from "@/lib/format";
import type { MyReadingPlan, PlanNotify, WyckoffReading } from "@/lib/reading";
import { PRIMARY_BTN, SECONDARY_BTN } from "./bits";

const ALL_ON: PlanNotify = { confirm: true, stop: true, change: true };
const TONE: Record<MyReadingPlan["status"], string> = { open: "text-fg-2", confirm: "text-pos", stop: "text-neg" };

export function SavedPlan({ data, entry, stop, risk, invalid, saved, onSaved }: {
  data: WyckoffReading; entry: number | null; stop: number | null; risk: number | null; invalid: boolean;
  saved: MyReadingPlan | null; onSaved: (plan: MyReadingPlan | null) => void;
}) {
  const router = useRouter();
  const [notify, setNotify] = useState<PlanNotify>(saved?.notify ?? ALL_ON);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const inputs = `${entry}|${stop}|${risk}`;
  // Kết quả lưu chỉ hiện khi ô nhập chưa đổi, không để "Đã lưu" cạnh số mới
  const [result, setMessage] = useState<{ bad: boolean; text: string; inputs: string } | null>(null);
  const message = result?.inputs === inputs ? result : null;
  const status = useRef<HTMLParagraphElement>(null), removeBtn = useRef<HTMLButtonElement>(null);
  // Đã lưu thì theo mốc lúc lưu. Mốc của cấu trúc có thể đã dời: báo và cho lưu lại. Khung tuần không biết mốc khung ngày
  const daily = data.timeframe === "1D", current = daily ? data.decision?.confirm ?? null : null;
  const confirm = saved ? saved.confirm : current;
  const moved = current != null && saved != null && fmtPrice(current) !== fmtPrice(saved.confirm);
  const noConfirm = confirm == null && current == null && (daily || saved != null);
  const same = !moved && saved != null && saved.entry === entry && saved.stop === stop && saved.risk_pct === risk
    && (Object.keys(notify) as (keyof PlanNotify)[]).every((k) => notify[k] === saved.notify[k]);

  async function run(action: () => Promise<string>) {
    setBusy(true); setMessage(null);
    try {
      setMessage({ bad: false, text: await action(), inputs });
      router.refresh();
    } catch (e: unknown) {
      const known = e instanceof ApiError && [401, 403, 409].includes(e.status);
      setMessage({ bad: true, text: known ? e.message : "Chưa thực hiện được. Kiểm tra kết nối rồi bấm lại.", inputs });
    } finally {
      setBusy(false); setAsking(false);
      status.current?.focus();   // nút vừa bấm bị khóa hoặc biến mất: giữ chỗ đứng của bàn phím
    }
  }
  const save = () => run(async () => {
    if (entry == null || stop == null || risk == null) return "";
    onSaved(await saveReadingPlan(data.symbol, { entry, stop, risk_pct: risk, notify_confirm: notify.confirm, notify_stop: notify.stop, notify_change: notify.change }));
    return "Đã lưu kế hoạch vào tài khoản của bạn.";
  });
  const remove = () => run(async () => {
    try { await deleteReadingPlan(data.symbol); }
    catch (e: unknown) { if (!(e instanceof ApiError && e.status === 404)) throw e; }   // đã xóa ở tab khác
    onSaved(null);
    return "Đã xóa kế hoạch. Trang không báo tin cho mã này nữa.";
  });
  const flip = (k: keyof PlanNotify) => (v: boolean) => { setMessage(null); setNotify({ ...notify, [k]: v }); };

  return (
    <>
      <div className="border-t border-line pt-3">
        <h3 className="m-0 text-sm font-semibold">Báo tôi sau phiên khi</h3>
        <div className="mt-1 text-[13px] tabular-nums">
          <Toggle label={confirm != null ? `Đóng cửa trên ${fmtPrice(confirm)}` : "Đóng cửa trên mốc xác nhận"}
            note={noConfirm ? "Cấu trúc hiện chưa có mốc xác nhận" : moved ? `Cấu trúc nay có mốc ${fmtPrice(current)}, bấm Lưu thay đổi để theo mốc mới` : "Mốc xác nhận của cấu trúc khi lưu"}
            checked={notify.confirm && !noConfirm} disabled={noConfirm} onChange={flip("confirm")} />
          <Toggle label="Đóng cửa dưới mức cắt lỗ" checked={notify.stop} onChange={flip("stop")} />
          <Toggle label="Giai đoạn hoặc pha thay đổi" checked={notify.change} onChange={flip("change")} />
        </div>
        <p className="mt-1.5 mb-0 text-xs text-muted">{data.symbol === "DEMO" ? "Mã mẫu có dữ liệu cố định nên không phát sinh tin. Với mã thật, tin hiện" : "Tin hiện"} ở chuông thông báo, và gửi qua Telegram hoặc email nếu bạn đã <Link href="/tai-khoan/thong-bao" className="underline underline-offset-2">bật kênh nhận</Link>. Trang không tự đặt lệnh.</p>
      </div>
      {saved && (
        <div className="rounded-lg bg-sunken px-3.5 py-3 text-[13px] tabular-nums">
          <p className="m-0 font-semibold">Đã lưu ngày {fmtDate(saved.saved)}: vào {fmtPrice(saved.entry)}, cắt lỗ {fmtPrice(saved.stop)}</p>
          <p className={cx("mt-1 mb-0", TONE[saved.status])}>{saved.note}</p>
        </div>
      )}
      <button type="button" disabled={invalid || busy || same} onClick={save} className={PRIMARY_BTN}>{busy ? "Đang xử lý" : same ? "Đã lưu" : saved ? "Lưu thay đổi" : "Lưu kế hoạch"}</button>
      {saved && (asking ? (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" disabled={busy} onClick={remove} className={cx(SECONDARY_BTN, "min-h-11 text-neg")}>Xóa kế hoạch này</button>
          <button type="button" autoFocus disabled={busy} onClick={() => { setAsking(false); setTimeout(() => removeBtn.current?.focus(), 0); }} className={cx(SECONDARY_BTN, "min-h-11")}>Giữ lại</button>
        </div>
      ) : <button ref={removeBtn} type="button" disabled={busy} onClick={() => setAsking(true)} className={cx(SECONDARY_BTN, "min-h-11")}>Xóa kế hoạch</button>)}
      <p ref={status} role="status" tabIndex={-1} className={cx("m-0 min-h-5 text-[13px] outline-none", message?.bad ? "text-neg" : "text-fg-2")}>{message?.text}</p>
    </>
  );
}
