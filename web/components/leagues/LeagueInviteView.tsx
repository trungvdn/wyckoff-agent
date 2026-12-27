"use client";

// Trang mời giải nhóm (#102): /giai-dau/vao/MML-XXXXXX. Thông tin công khai trong nhóm (tên, chủ giải, số người, luật),
// đặt biệt danh lần đầu, tích đồng ý luật rồi vào giải. Server kiểm tra mã, số người, thời gian vào muộn, bản luật.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { errMessage, inputCls } from "@/components/portfolio/OrderTicket";
import { ContestBar } from "@/components/contests/ContestBar";
import { primaryLink } from "@/components/contests/contestUi";
import { Button } from "@/components/ui/Button";
import { Card, Eyebrow, cx } from "@/components/ui/Card";
import { joinLeague, setContestNickname } from "@/lib/api";
import { fmtInt } from "@/lib/format";
import { LEAGUES_HREF, NARROW_FRAME, leagueHref } from "@/lib/market";
import type { LeagueInvite } from "@/lib/types";
import { FORMAT_HINT, FORMAT_LABEL, LeagueCrest, LeagueRules, LeagueStatusPill, VIRTUAL_NOTE, progressText } from "./leagueUi";

export function LeagueInviteView({ invite, data, nickname }: { invite: string; data: LeagueInvite; nickname: string | null }) {
  const router = useRouter();
  const [nick, setNick] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!nickname && !nick.trim()) { setError("Đặt biệt danh trước khi vào giải."); return; }
    if (!agreed) { setError("Đọc và đồng ý luật giải trước khi vào."); return; }
    setBusy(true);
    try {
      if (!nickname) await setContestNickname(nick.trim());
      const lg = await joinLeague(invite, data.rules_version);
      router.push(leagueHref(lg.code));
    } catch (err) {
      setError(errMessage(err, "Không vào được giải.").message);
      setBusy(false);
    }
  }

  return (
    <main className={cx("flex flex-col gap-4 sm:gap-5", NARROW_FRAME)}>
      <ContestBar active="league" />
      <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4">
        <Card labelledBy="invite-h">
          <div className="flex items-start gap-3">
          <LeagueCrest name={data.name} status={data.status} crest={data.crest} />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <p className="m-0 text-[13px] text-muted">{data.owner} mời bạn vào giải nhóm</p>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <h1 id="invite-h" className="m-0 text-xl font-semibold text-fg">{data.name}</h1>
              <LeagueStatusPill status={data.status} />
            </div>
            <p className="m-0 text-[13px] text-muted">{fmtInt(data.members)}/{fmtInt(data.max_members)} người · {progressText(data)}</p>
            {data.description && <p className="m-0 mt-1 text-sm text-fg-2">{data.description}</p>}
          </div>
          </div>
          <LeagueRules lg={data} />
          <p className="m-0 text-[13px] text-muted">{FORMAT_LABEL[data.format]}: {FORMAT_HINT[data.format]}</p>
        </Card>
        <Card labelledBy="invite-join-h">
          <Eyebrow id="invite-join-h">Vào giải</Eyebrow>
          {data.joined ? (
            <div className="flex flex-col gap-3">
              <p className="m-0 text-sm text-fg-2">Bạn đã ở giải này.</p>
              <Link href={leagueHref(data.code)} className={cx(primaryLink, "self-start")}>Mở giải</Link>
            </div>
          ) : !data.can_join ? (
            <div className="flex flex-col gap-3">
              <p className="m-0 text-sm text-fg-2">{data.join_issue ?? "Giải không nhận thêm người lúc này."}</p>
              <Link href={LEAGUES_HREF} className="self-start text-sm text-pos hover:underline">Về Giải nhóm</Link>
            </div>
          ) : (
            <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
              <p className="m-0 text-sm text-fg-2">Bạn được cấp một tài khoản tiền ảo riêng cho giải; lệnh đặt ở Đầu tư giả lập, chọn tài khoản của giải. Bảng xếp hạng chỉ hiện biệt danh và kết quả.</p>
              {nickname ? (
                <p className="m-0 text-sm">Biệt danh trên bảng xếp hạng: <span className="font-semibold">{nickname}</span></p>
              ) : (
                <label className="flex flex-col gap-1.5">
                  <span className="text-[13px] text-muted">Biệt danh trên bảng xếp hạng (3 – 20 ký tự: chữ, số, dấu gạch dưới)</span>
                  <input value={nick} onChange={(e) => { setNick(e.target.value); setError(null); }} maxLength={20} autoComplete="off" placeholder="Lua_mua" className={inputCls} />
                </label>
              )}
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" checked={agreed} onChange={(e) => { setAgreed(e.target.checked); setError(null); }} className="mt-0.5 size-4 accent-pos" />
                <span>Tôi đã đọc và đồng ý luật giải ở trên (bản {fmtInt(data.rules_version)}).</span>
              </label>
              <p role={error ? "alert" : undefined} className={cx("m-0 min-h-5 text-[13px] text-neg", !error && "invisible")}>{error ?? "—"}</p>
              <Button type="submit" disabled={busy} className="self-start">Vào giải</Button>
            </form>
          )}
        </Card>
        <p className="m-0 text-xs text-muted">{VIRTUAL_NOTE}</p>
      </div>
    </main>
  );
}

/** Mã mời sai, giải đã hủy hoặc người xem không ở giải: thông báo riêng của Giải nhóm, có đường về danh sách. */
export function LeagueMissing({ title, message }: { title: string; message: string }) {
  return (
    <main className={cx("flex flex-col gap-4 sm:gap-5", NARROW_FRAME)}>
      <ContestBar active="league" />
      <Card labelledBy="league-missing-h" className="mx-auto w-full max-w-[640px]">
        <h1 id="league-missing-h" className="m-0 text-lg font-semibold text-fg">{title}</h1>
        <p className="m-0 text-sm text-fg-2">{message}</p>
        <Link href={LEAGUES_HREF} className={cx(primaryLink, "self-start")}>Về Giải nhóm</Link>
      </Card>
    </main>
  );
}
