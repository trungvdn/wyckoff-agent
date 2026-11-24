"use client";

// Tham gia giải (#86): đặt biệt danh (lần đầu), đọc thể lệ, tích đồng ý rồi tham gia. Server kiểm tra biệt danh, thời
// gian đăng ký và phiên bản thể lệ; thể lệ vừa đổi thì API trả 409 và người dùng đọc lại.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Modal, errMessage, inputCls } from "@/components/portfolio/OrderTicket";
import { Button } from "@/components/ui/Button";
import { joinContest, setContestNickname } from "@/lib/api";
import { fmtVnd } from "@/lib/format";
import { CONTEST_RULES_HREF } from "@/lib/market";
import type { ContestInfo, ContestProfile } from "@/lib/types";

export function JoinContestButton({ contest, profile, rulesVersion, onJoined }: {
  contest: ContestInfo;
  profile: ContestProfile | null;
  rulesVersion: number;
  onJoined?: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Tham gia</Button>
      {open && <JoinDialog contest={contest} profile={profile} rulesVersion={rulesVersion} onClose={() => setOpen(false)} onJoined={onJoined} />}
    </>
  );
}

function JoinDialog({ contest, profile, rulesVersion, onClose, onJoined }: {
  contest: ContestInfo;
  profile: ContestProfile | null;
  rulesVersion: number;
  onClose: () => void;
  onJoined?: () => void;
}) {
  const router = useRouter();
  const [nickname, setNickname] = useState(profile?.nickname ?? "");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!profile && !nickname.trim()) { setError("Đặt biệt danh trước khi tham gia."); return; }
    if (!agreed) { setError("Đọc và đồng ý thể lệ trước khi tham gia."); return; }
    setBusy(true);
    try {
      if (!profile) await setContestNickname(nickname.trim());
      await joinContest(contest.code, rulesVersion);
      onClose();
      onJoined?.();
      router.refresh();
    } catch (err) {
      setError(errMessage(err, "Không tham gia được giải.").message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal label={`Tham gia ${contest.name}`} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
        <p className="m-0 text-fg-2">
          Bạn được cấp tài khoản {fmtVnd(contest.capital)} tiền ảo riêng cho giải, cấp một lần, không đặt lại được. Lệnh đặt ở Đầu tư giả lập, chọn tài khoản của giải.
        </p>
        {profile ? (
          <p className="m-0">Biệt danh trên bảng xếp hạng: <span className="font-semibold">{profile.display}</span></p>
        ) : (
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] text-muted">Biệt danh trên bảng xếp hạng (3 – 20 ký tự: chữ, số, dấu gạch dưới)</span>
            <input
              value={nickname}
              onChange={(e) => { setNickname(e.target.value); setError(null); }}
              maxLength={20}
              autoComplete="off"
              placeholder="Lua_mua"
              className={inputCls}
            />
          </label>
        )}
        <label className="flex items-start gap-2">
          <input type="checkbox" checked={agreed} onChange={(e) => { setAgreed(e.target.checked); setError(null); }} className="mt-1 size-4 accent-pos" />
          <span>
            Tôi đã đọc và đồng ý{" "}
            <Link href={CONTEST_RULES_HREF} target="_blank" className="text-pos underline-offset-2 hover:underline">thể lệ giải</Link>
            {" "}(phiên bản {rulesVersion}).
          </span>
        </label>
        {error && <p role="alert" className="m-0 text-[13px] text-neg">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Quay lại</Button>
          <Button type="submit" disabled={busy}>Tham gia</Button>
        </div>
      </form>
    </Modal>
  );
}
