"use client";

// Thách đấu bạn bè của Đấu Trường Nến Mù (#103 giai đoạn 2, docs/games.md#thách-đấu-bạn-bè): thẻ tạo phòng sau trận với
// bot (mã DUEL-XXXXX, chép link, gửi tới giải nhóm khi mở từ trang giải), thẻ ở sảnh chờ (tạo phòng trước rồi mới đấu,
// ô nhập mã), sảnh phòng khi mở `?phong=` (lời thách đấu, luật, nút đấu), bảng kết quả phòng. Server chấm lại mọi lượt; giao diện chỉ hiển
// thị con số API trả. Người chưa đấu không thấy lợi nhuận của ai trên bảng.
import { ArrowRight, Check, Clock3, Coins, Copy, Crown, DoorOpen, Handshake, Hourglass, LoaderCircle, RefreshCw, Repeat, Send, ShieldX, Swords, UserRound, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { errMessage } from "@/components/portfolio/OrderTicket";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { pnlTone } from "@/components/paper/labels";
import { createDuelRoom } from "@/lib/api";
import { fmtDateTime, fmtMoney, fmtPct2 } from "@/lib/format";
import { DUEL_GAME_HREF } from "@/lib/market";
import { ROOM_PARAM, readSeen, round2, roomUrl, type DuelOrder, type DuelRoom, type DuelRoomEntry, type Outcome } from "@/lib/games/duel";

const OUTCOME: Record<Outcome, { label: string; cls: string; icon: typeof Crown }> = {
  win: { label: "Thắng chủ phòng", cls: "text-pos", icon: Crown },
  draw: { label: "Hòa", cls: "text-ref", icon: Handshake },
  lose: { label: "Thua chủ phòng", cls: "text-neg", icon: ShieldX },
};

export const roomHref = (code: string) => `${DUEL_GAME_HREF}?${ROOM_PARAM}=${encodeURIComponent(code)}`;

/** Nút chép link phòng; trình duyệt chặn clipboard thì người dùng vẫn chép tay được từ ô mã. */
function CopyLink({ code }: { code: string }) {
  const [state, setState] = useState<"idle" | "done" | "fail">("idle");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(roomUrl(code));
      setState("done");
    } catch {
      setState("fail");
    }
    window.setTimeout(() => setState("idle"), 2500);
  };
  return (
    <Button variant="ghost" onClick={copy} className="inline-flex items-center gap-2">
      {state === "done" ? <Check className="size-4 text-pos" aria-hidden /> : <Copy className="size-4" aria-hidden />}
      <span aria-live="polite">{state === "done" ? "Đã chép link" : state === "fail" ? "Không chép được, hãy chép mã" : "Chép link"}</span>
    </Button>
  );
}

function CodeBox({ code }: { code: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="rounded-lg border border-game-accent/50 bg-game-accent/10 px-3 py-2 font-mono text-lg font-black tracking-widest text-game-accent select-all">{code}</span>
      <CopyLink code={code} />
    </div>
  );
}

/** Sau trận với bot: tạo phòng để bạn bè đấu đúng biểu đồ này với lệnh của bạn. */
export function ChallengeCreate({ scenarioId, orders, league }: {
  scenarioId: string;
  orders: DuelOrder[];
  /** Mở trận từ trang giải nhóm (`?giai=`): lời thách đấu gửi tới thành viên giải */
  league: { code: string; name: string } | null;
}) {
  const [room, setRoom] = useState<DuelRoom | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      setRoom(await createDuelRoom({ scenarioId, orders, league: league?.code ?? null }));
    } catch (e) {
      setError(errMessage(e, "Không tạo được phòng thách đấu.").message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-game-accent/40 bg-game-accent/5 p-3.5 sm:flex-row sm:items-center sm:gap-4">
      <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-game-accent/40 bg-game-accent/10 text-game-accent">
        <Swords className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="m-0 text-sm font-bold text-fg">{room ? "Phòng thách đấu đã mở" : "Thách đấu bạn bè với trận này"}</p>
        <p className="m-0 mt-0.5 text-[13px] leading-relaxed text-fg-2">
          {room
            ? league
              ? <>Thành viên <b className="text-fg">{league.name}</b> đã nhận thông báo. Phòng mở 7 ngày, mỗi người đấu một lần.</>
              : "Gửi mã hoặc link cho bạn bè. Phòng mở 7 ngày, mỗi người đấu một lần."
            : <>Bạn bè chơi đúng biểu đồ này, lệnh của bạn chạy như bóng ma theo từng nến{league && <> · gửi tới giải nhóm <b className="text-fg">{league.name}</b></>}.</>}
        </p>
        {error && <p className="m-0 mt-1 text-sm text-neg" role="alert">{error}</p>}
      </div>
      <div className="shrink-0">
        {room ? (
          <div className="flex flex-col items-start gap-2 sm:items-end">
            <CodeBox code={room.code} />
            <Link href={roomHref(room.code)} className="text-xs font-semibold text-game-accent no-underline hover:underline">Xem bảng của phòng</Link>
          </div>
        ) : (
          <Button onClick={create} disabled={busy} aria-busy={busy} className="inline-flex items-center gap-2">
            {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : league ? <Send className="size-4" aria-hidden /> : <Users className="size-4" aria-hidden />}
            {league ? "Gửi lời thách đấu" : "Tạo phòng thách đấu"}
          </Button>
        )}
      </div>
    </div>
  );
}

/** Bảng kết quả phòng: chủ phòng trước, người nhận theo lợi nhuận (server sắp). */
export function RoomBoard({ room }: { room: DuelRoom }) {
  return (
    <div>
      <h2 className="m-0 mb-2 flex items-center gap-2 text-sm font-semibold text-fg">
        Bảng của phòng <span className="font-mono text-xs font-semibold text-game-accent">{room.code}</span>
        <span className="text-xs font-normal text-muted">· {room.entries.length} người</span>
      </h2>
      {room.entries.length === 0 && <p className="m-0 rounded-lg bg-sunken px-3 py-2.5 text-[13px] text-muted">Chưa ai đấu phòng này.</p>}
      <ol className="m-0 flex list-none flex-col gap-1 p-0">
        {room.entries.map((e, k) => <BoardRow key={`${e.nickname}-${e.at}`} e={e} rank={k + 1} hidden={!room.played} />)}
      </ol>
      {!room.played && <p className="m-0 mt-1.5 text-xs text-muted">Lợi nhuận của mọi người hiện sau khi bạn đấu xong.</p>}
    </div>
  );
}

function BoardRow({ e, rank, hidden }: { e: DuelRoomEntry; rank: number; hidden: boolean }) {
  const o = e.outcome ? OUTCOME[e.outcome] : null;
  const p = e.roiPct == null ? null : round2(e.roiPct);
  return (
    <li className={cx("flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px]", e.you ? "border border-pos/40 bg-pos-soft" : "bg-sunken")}>
      <span className="w-5 shrink-0 text-center font-mono text-xs text-muted tabular-nums">{hidden ? "·" : rank}</span>
      <span className="min-w-0 flex-1 truncate">
        <span className={cx("font-semibold", e.you ? "text-fg" : "text-fg-2")}>{e.nickname}{e.you && " (bạn)"}</span>
        {e.role === "owner"
          ? <span className="ml-2 rounded-full bg-game-accent/12 px-2 py-0.5 text-[11px] font-semibold text-game-accent">Chủ phòng</span>
          : o ? <span className={cx("ml-2 text-xs font-semibold", o.cls)}>{o.label}</span>
            : <span className="ml-2 text-xs text-muted">Chờ chủ phòng</span>}
      </span>
      <span className="hidden text-xs text-muted tabular-nums sm:inline">{e.finalNavVnd == null ? "—" : fmtMoney(e.finalNavVnd)}</span>
      <span className={cx("w-20 shrink-0 text-right font-mono font-bold tabular-nums", p == null ? "text-muted" : pnlTone(p))}>{p == null ? "?" : fmtPct2(p)}</span>
    </li>
  );
}

/** Mã phòng hợp lệ: DUEL- và 5 ký tự trong bảng mã của server (không có I, L, O, 0, 1). */
const CODE_RE = /^DUEL-[A-HJKMNP-Z2-9]{5}$/;

/** Chuẩn hóa mã người dùng gõ: " duel 7kq3m" -> "DUEL-7KQ3M"; sai dạng thì null. */
export function parseCode(text: string): string | null {
  const c = text.trim().toUpperCase().replace(/\s+/g, "");
  const full = c.startsWith("DUEL-") ? c : c.startsWith("DUEL") ? `DUEL-${c.slice(4)}` : `DUEL-${c}`;
  return CODE_RE.test(full) ? full : null;
}

/** Ô nhập mã phòng: kiểm tra dạng mã trước khi mở, báo lỗi ngay dưới ô. */
function CodeForm({ id, label = "Vào phòng" }: { id: string; label?: string }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const c = parseCode(code);
    if (!c) {
      setError("Mã gồm DUEL- và 5 ký tự, ví dụ DUEL-7KQ3M (không có chữ I, L, O và số 0, 1).");
      return;
    }
    setError(null);
    router.push(roomHref(c));
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-1" noValidate>
      <div className="flex gap-2">
        <label htmlFor={id} className="sr-only">Mã phòng thách đấu</label>
        <input
          id={id} value={code} onChange={(e) => { setCode(e.target.value); setError(null); }} placeholder="DUEL-XXXXX" maxLength={12}
          autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-invalid={!!error} aria-describedby={error ? `${id}-err` : undefined}
          className={cx(
            "h-10 min-w-0 flex-1 rounded-lg border bg-surface px-3 font-mono text-sm tracking-wider text-fg uppercase placeholder:text-faint focus-visible:outline-2 focus-visible:outline-game-accent",
            error ? "border-neg" : "border-line",
          )}
        />
        <Button type="submit" variant="ghost" disabled={!code.trim()} className="h-10 shrink-0">{label}</Button>
      </div>
      {error && <p id={`${id}-err`} className="m-0 text-xs text-neg" role="alert">{error}</p>}
    </form>
  );
}

/** Sảnh của phòng thách đấu (`?phong=`): ai thách đấu, luật, đấu lượt của mình hoặc xem bảng; mã sai thì nhập lại. */
export function RoomLobby({ code, room, loading, error, onAccept, onBots, onReload }: {
  code: string;
  room: DuelRoom | null;
  loading: boolean;
  /** `missing`: không có phòng với mã này (404) */
  error: { message: string; missing: boolean } | null;
  onAccept: () => void;
  onBots: () => void;
  onReload: () => void;
}) {
  const can = !!room && room.open && !room.played;
  const ownerTurn = !!room?.owner.you;
  const waiting = !!room && room.played && room.open && room.entries.length < 2;
  return (
    <section aria-labelledby="room-title" aria-busy={loading} className="relative mx-auto w-full max-w-[960px] animate-game-rise overflow-hidden rounded-2xl border border-line bg-surface">
      <div aria-hidden className="pointer-events-none absolute -top-32 -right-24 size-80 rounded-full bg-game-accent/10 blur-3xl" />
      <div className="relative grid gap-5 p-4 sm:p-7 md:grid-cols-[1.1fr_1fr] md:gap-8">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="w-fit rounded-full border border-game-accent/40 bg-game-accent/10 px-2.5 py-0.5 font-mono text-xs font-semibold text-game-accent">{room?.code ?? code.toUpperCase()}</span>
            <h1 id="room-title" className="m-0 text-[26px] leading-tight font-bold tracking-tight text-fg sm:text-[30px]">
              {room ? (room.owner.you ? "Phòng thách đấu của bạn" : `${room.owner.nickname} thách đấu bạn`)
                : error?.missing ? "Không tìm thấy phòng" : "Phòng thách đấu"}
            </h1>
            {room && (
              <p className="m-0 text-[15px] leading-relaxed text-fg-2">
                {room.owner.you
                  ? room.owner.played
                    ? "Gửi mã cho bạn bè. Mỗi lượt đấu xong bạn nhận thông báo kết quả."
                    : "Gửi mã cho bạn bè, rồi đấu lượt của bạn lúc nào cũng được trong 7 ngày. Người đấu sau thấy lệnh của người đấu trước chạy như bóng ma."
                  : !room.owner.played
                    ? "Chủ phòng chưa đấu: bạn đấu trước trên biểu đồ này, kết quả có khi chủ phòng đấu xong."
                    : "Cùng biểu đồ, cùng số vốn. Lệnh của chủ phòng chạy như bóng ma theo từng nến: ai có tài sản cao hơn sau phí, thuế thì thắng."}
              </p>
            )}
            {room?.league && (
              <p className="m-0 text-[13px] text-muted">Trong giải nhóm <Link href={`/giai-dau/nhom/${encodeURIComponent(room.league.code)}`} className="font-semibold text-fg-2 hover:text-fg">{room.league.name}</Link></p>
            )}
          </div>

          {loading && !room && (
            <p className="m-0 inline-flex items-center gap-2 text-sm text-muted" role="status"><LoaderCircle className="size-4 animate-spin" aria-hidden />Đang mở phòng...</p>
          )}
          {error && !room && (
            <div className="flex flex-col gap-2.5 rounded-lg border border-neg/40 bg-neg-soft px-3 py-3" role="alert">
              <p className="m-0 text-sm text-fg">{error.message}</p>
              {error.missing
                ? <CodeForm id="room-code-retry" label="Mở phòng" />
                : <Button variant="ghost" onClick={onReload} className="inline-flex w-fit items-center gap-2"><RefreshCw className="size-4" aria-hidden />Thử lại</Button>}
            </div>
          )}

          {room && (
            <>
              <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0" aria-label="Thông số trận">
                <Fact icon={Coins} label="Vốn mỗi bên" value={fmtMoney(room.rules.capitalVnd)} />
                <Fact icon={Clock3} label="Thời lượng" value={`${room.rules.runBars} giây`} sub={`${room.rules.leadBars} nến đọc trước, ${room.rules.runBars} nến chạy`} />
                <Fact icon={Repeat} label="Lượt lệnh" value={`${room.rules.maxBuys} Mua · ${room.rules.maxSells} Bán`} />
              </ul>
              <p className="m-0 text-[13px] text-muted">
                {room.open ? <>Nhận thách đấu tới <b className="text-fg-2 tabular-nums">{fmtDateTime(room.expiresAt)}</b></> : "Phòng đã hết hạn nhận thách đấu, chỉ còn xem bảng."}
                {room.played && " · Bạn đã đấu phòng này."}
              </p>
              {room.owner.you && <CodeBox code={room.code} />}
              {can && <p className="m-0 text-xs text-muted">Mỗi người đấu một lần. Rời trang giữa trận thì lượt chưa được ghi, vào lại để đấu từ đầu.</p>}
            </>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {can && (
              <Button autoFocus onClick={onAccept} className="inline-flex h-12 items-center gap-2 px-6 text-[15px]">
                <Swords className="size-4" aria-hidden />{ownerTurn ? "Đấu lượt của bạn" : "Nhận thách đấu"} <ArrowRight className="size-4" aria-hidden />
              </Button>
            )}
            <Button variant={can ? "ghost" : "primary"} autoFocus={!can && !error} onClick={onBots} className="inline-flex items-center gap-2">
              <UserRound className="size-4" aria-hidden />Đấu với bot
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          {room ? (
            <>
              <RoomBoard room={room} />
              {waiting && (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-line px-3 py-2.5 text-[13px] text-fg-2" role="status">
                  <Hourglass className="size-4 shrink-0 text-game-accent" aria-hidden />
                  <span className="min-w-0 flex-1">Đang chờ đối thủ đấu. Bạn nhận thông báo ở chuông khi có kết quả.</span>
                  <Button variant="ghost" onClick={onReload} disabled={loading} className="inline-flex h-9 items-center gap-1.5">
                    <RefreshCw className={cx("size-4", loading && "animate-spin")} aria-hidden />Làm mới
                  </Button>
                </div>
              )}
            </>
          ) : loading ? <div className="h-40 animate-pulse rounded-xl bg-sunken" aria-hidden /> : null}
          <p className="m-0 text-xs leading-relaxed text-muted">
            Server chấm lại lệnh của mọi người theo cùng luật khớp, phí, thuế. Mã cổ phiếu và ngày chỉ công bố sau khi đấu xong.
            Dữ liệu quá khứ để luyện phản xạ, không phải khuyến nghị mua bán.
          </p>
        </div>
      </div>
    </section>
  );
}

/** Ô kết quả phòng ở màn tổng kết lượt đấu: đang gửi, lỗi (Gửi lại), bảng của phòng sau khi server chấm. */
export function RoomResult({ room, submit, onRetry, onRoom }: {
  room: DuelRoom | null;
  submit: { state: "sending" | "done" } | { state: "error"; message: string; retry: boolean } | null;
  onRetry: () => void;
  onRoom: () => void;
}) {
  if (!submit || submit.state === "sending") {
    return (
      <p className="m-0 inline-flex items-center gap-2 text-sm text-muted" role="status">
        <LoaderCircle className="size-4 animate-spin" aria-hidden />Đang gửi lượt đấu để server chấm lại...
      </p>
    );
  }
  if (submit.state === "error") {
    return (
      <div className="flex flex-col gap-2 rounded-lg border border-neg/40 bg-neg-soft px-3 py-3" role="alert">
        <p className="m-0 text-sm text-fg">{submit.message}</p>
        <div className="flex flex-wrap gap-2">
          {submit.retry && <Button onClick={onRetry} className="inline-flex items-center gap-2"><RefreshCw className="size-4" aria-hidden />Gửi lại</Button>}
          <Button variant="ghost" onClick={onRoom}>Về phòng</Button>
        </div>
        {submit.retry && <p className="m-0 text-xs text-muted">Kết quả trên màn này chưa được ghi cho tới khi gửi thành công.</p>}
      </div>
    );
  }
  if (!room) return null;
  const waiting = room.result ? room.result.outcome == null : false;
  return (
    <div className="flex flex-col gap-3">
      {waiting && (
        <p className="m-0 flex items-center gap-2 text-[13px] text-fg-2" role="status">
          <Hourglass className="size-4 shrink-0 text-game-accent" aria-hidden />
          Đã ghi lượt của bạn. Đối thủ chưa đấu: bạn nhận thông báo ở chuông khi có kết quả.
        </p>
      )}
      <RoomBoard room={room} />
      <div className="flex flex-wrap items-center gap-2">
        {room.owner.you && <CodeBox code={room.code} />}
        <Button variant="ghost" onClick={onRoom} className="inline-flex items-center gap-2"><DoorOpen className="size-4" aria-hidden />Về phòng</Button>
      </div>
    </div>
  );
}

function Fact({ icon: Icon, label, value, sub }: { icon: typeof Clock3; label: string; value: string; sub?: string }) {
  return (
    <li className="flex min-w-0 flex-col gap-1 rounded-lg border border-line bg-raised px-2.5 py-2">
      <span className="flex items-center gap-1.5 text-xs text-muted"><Icon className="size-3.5 shrink-0 text-game-accent" aria-hidden />{label}</span>
      <span className="text-[13px] font-bold text-fg tabular-nums sm:text-base">{value}</span>
      {sub && <span className="text-[11px] leading-tight text-muted">{sub}</span>}
    </li>
  );
}

/** Thẻ ở sảnh chờ: tạo phòng ngay (server chọn biểu đồ, chưa cần đấu) và ô nhập mã phòng bạn bè gửi. */
export function JoinRoomCard({ league }: { league: { code: string; name: string } | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const create = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const room = await createDuelRoom({ seen: readSeen(), league: league?.code ?? null });
      router.push(roomHref(room.code));
    } catch (e) {
      setError(errMessage(e, "Không tạo được phòng thách đấu. Kiểm tra kết nối rồi thử lại.").message);
      setBusy(false);
    }
  };
  return (
    <div className="game-card-hi relative flex flex-col gap-3 overflow-hidden rounded-xl border border-transparent p-3.5 ring-1 ring-game-duel/30">
      <div aria-hidden className="pointer-events-none absolute -top-12 -right-10 size-32 rounded-full bg-game-duel/20 blur-2xl" />
      <h2 className="relative m-0 flex items-center gap-2 text-sm font-black tracking-wide text-fg uppercase"><Users className="size-4.5 text-game-duel" aria-hidden />Thách đấu bạn bè (PvP)</h2>
      <p className="relative m-0 text-xs leading-relaxed text-fg-2">
        Tạo phòng để lấy mã gửi bạn bè. Hai bên đấu cùng một biểu đồ, ai đấu trước cũng được.
        {league && <> Lời thách đấu gửi tới giải nhóm <b className="text-fg">{league.name}</b>.</>}
      </p>
      <Button onClick={create} disabled={busy} aria-busy={busy} className="relative inline-flex h-11 items-center justify-center gap-2">
        {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : league ? <Send className="size-4" aria-hidden /> : <Swords className="size-4" aria-hidden />}
        {busy ? "Đang tạo phòng..." : league ? "Tạo phòng, gửi tới giải" : "Tạo phòng thách đấu"}
      </Button>
      {error && <p className="relative m-0 text-xs text-neg" role="alert">{error}</p>}
      <div className="relative flex flex-col gap-1.5 border-t border-line pt-2.5">
        <p className="m-0 text-xs text-muted">Có mã của bạn bè?</p>
        <CodeForm id="duel-code" />
      </div>
    </div>
  );
}
