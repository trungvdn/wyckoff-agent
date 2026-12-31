"use client";

// Trao thưởng giải đấu (#86 bước 7a, docs/contests.md#giải-thưởng): chọn một giải ở bảng trên, dưới là bảng phiên cuối (người
// thắng, lý do không nhận giải), lịch sử lệnh của một người (ghi nhật ký), loại hoặc bỏ loại (người thắng chọn lại), trao
// thưởng (cộng gói, gửi email) và lịch lễ trao giải. Mọi số do API tính.
import { useEffect, useRef, useState } from "react";
import { SIDE, STATUS as ORDER_STATUS } from "@/components/paper/labels";
import { cx } from "@/components/ui/Card";
import { awardContest, getAdminContest, getAdminContestOrders, setContestDisqualified } from "@/lib/api";
import { fmtBoardPrice, fmtDate, fmtDateTime, fmtInt, fmtPct2 } from "@/lib/format";
import type { AdminContest, AdminContestOrders, AdminContestReview, AdminContestRow } from "@/lib/types";
import { useAdmin } from "./AdminShell";
import { CeremonyAdmin } from "./CeremonyAdmin";
import { CONTEST_TONE } from "./labels";
import { Btn, DataTable, Dot, Empty, errText, LoadError, Panel, RowsSkeleton, TD } from "./ui";

const NUM = "text-right";

function PrizeCell({ r }: { r: AdminContestRow }) {
  if (!r.prize) return <span className="text-muted">{r.issue ?? "—"}</span>;
  const p = r.prize;
  return (
    <>
      <span className="font-medium">{p.label}</span>
      <span className="block text-xs text-muted">{p.plan_name}, {fmtInt(p.days)} ngày</span>
      {p.granted_at
        ? <span className="block text-xs text-pos">Đã cộng {fmtDateTime(p.granted_at)}{p.notified_at ? ", đã gửi email" : ""}</span>
        : r.issue && <span className="block text-xs text-neg">{r.issue}</span>}
    </>
  );
}

function Orders({ code, login, onClose }: { code: string; login: string; onClose: () => void }) {
  const [data, setData] = useState<AdminContestOrders | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const head = useRef<HTMLDivElement>(null);
  // Mỗi lần gọi ghi một dòng nhật ký: chỉ hỏi khi mở khung hoặc bấm Thử lại
  const asked = useRef(-1);
  useEffect(() => {
    if (asked.current === attempt) return;
    asked.current = attempt;
    head.current?.scrollIntoView({ block: "nearest" });
    getAdminContestOrders(code, login).then(setData).catch((err: unknown) => setError(errText(err)));
  }, [code, login, attempt]);
  return (
    <div ref={head} className="scroll-mt-4">
      <Panel title={<span className="wrap-anywhere">Lệnh trong tài khoản giải của {login}</span>} action={<Btn onClick={onClose}>Đóng</Btn>}>
        <p className="m-0 px-5 pb-3.5 text-[13px] text-muted max-[820px]:px-4">
          Dữ liệu riêng của người dùng: lần xem này đã ghi vào nhật ký quản trị.{data && ` Tối đa ${fmtInt(data.limit)} lệnh gần nhất.`}
        </p>
        {error ? <LoadError message={error} onRetry={() => { setError(null); setAttempt((n) => n + 1); }} />
          : !data ? <RowsSkeleton rows={4} />
          : data.orders.length === 0 ? <Empty>Người này chưa đặt lệnh nào trong giải.</Empty> : (
            <DataTable
              label={`Lệnh của ${login}`} minWidth={760}
              cols={[
                { label: "Đặt lúc", width: "18%" }, { label: "Phiên", width: "14%" }, { label: "Mã", width: "10%" }, { label: "Lệnh", width: "12%" },
                { label: "Giá", width: "10%", right: true }, { label: "KL", width: "11%", right: true }, { label: "Khớp", width: "11%", right: true }, { label: "Trạng thái", width: "14%" },
              ]}
            >
              {data.orders.map((o) => (
                <tr key={o.id}>
                  <td className={TD}>{fmtDateTime(o.placed_at)}</td>
                  <td className={TD}>{fmtDate(o.session_date)}</td>
                  <td className={cx(TD, "font-semibold")}>{o.symbol}</td>
                  <td className={TD}>{SIDE[o.side]} {o.kind}</td>
                  <td className={cx(TD, NUM)}>{o.price == null ? o.kind : fmtBoardPrice(o.price)}</td>
                  <td className={cx(TD, NUM)}>{fmtInt(o.quantity)}</td>
                  <td className={cx(TD, NUM)}>{fmtInt(o.filled)}</td>
                  <td className={TD}>{ORDER_STATUS[o.status]}</td>
                </tr>
              ))}
            </DataTable>
          )}
      </Panel>
    </div>
  );
}

function Review({ contest }: { contest: AdminContest }) {
  const { confirm, say, refresh } = useAdmin();
  const code = contest.code;
  const [data, setData] = useState<AdminContestReview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [login, setLogin] = useState<string | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    getAdminContest(code, ctrl.signal).then(setData).catch((err: unknown) => {
      if (!ctrl.signal.aborted) setError(errText(err));
    });
    return () => ctrl.abort();
  }, [code, attempt]);

  if (!data) {
    return (
      <Panel title={`${contest.name}, bảng phiên cuối`}>
        {error ? <LoadError message={error} onRetry={() => { setError(null); setAttempt((n) => n + 1); }} /> : <RowsSkeleton rows={8} />}
      </Panel>
    );
  }

  const editable = data.status !== "awarded" && !data.rows.some((r) => r.prize?.granted_at);
  const toGrant = data.rows.filter((r) => r.prize && !r.prize.granted_at).length;
  const repick = data.closed ? "Người thắng được chọn lại." : "";

  const askAward = () => confirm({
    title: `Trao thưởng ${data.name}?`,
    body: `Cộng gói cho ${fmtInt(toGrant)} người thắng chưa nhận và gửi email báo giải. Không hoàn tác được.`,
    action: "Trao thưởng",
    run: async () => {
      const r = await awardContest(code);
      setData(r.review);
      say(`Đã cộng gói cho ${fmtInt(r.granted.length)} người, gửi ${fmtInt(r.emailed)} email.`);
      refresh();
    },
  });

  const askDisqualify = (r: AdminContestRow) => {
    const out = !!r.disqualified;
    const name = r.nickname || r.login;
    confirm({
      title: `${out ? "Bỏ loại" : "Loại"} ${name}?`,
      body: out ? repick || "Người này được xét giải trở lại." : `${repick} Hạng trên bảng giữ nguyên.`.trim(),
      action: out ? "Bỏ loại" : "Loại khỏi giải thưởng",
      danger: !out,
      needReason: !out,
      run: async (reason) => {
        const res = await setContestDisqualified(code, r.login, out ? "" : reason);
        setData(res.review);
        const changes = [...res.removed.map((u) => `bỏ ${u}`), ...res.added.map((u) => `thêm ${u}`)];
        say(`${out ? "Đã bỏ loại" : "Đã loại"} ${name}.${changes.length ? ` Người thắng: ${changes.join(", ")}.` : ""}`);
        refresh();
      },
    });
  };

  return (
    <>
      <Panel
        title={`${data.name}, bảng phiên cuối`}
        action={data.status === "awarded"
          ? <Btn kind="primary" disabled>Đã trao thưởng</Btn>
          : <Btn kind="primary" disabled={!data.can_award} onClick={askAward}>{toGrant > 0 ? `Trao thưởng cho ${fmtInt(toGrant)} người` : "Trao thưởng"}</Btn>}
      >
        <p className="m-0 px-5 pb-3.5 text-[13px] text-muted max-[820px]:px-4">
          Nhận giải cần ít nhất {fmtInt(data.min_active_sessions)} phiên có lệnh khớp. Loại một người thì hệ thống chọn lại người thắng.
          {data.status !== "awarded" && !data.can_award && data.award_blocker && <span className="block text-event">{data.award_blocker}</span>}
        </p>
        {!data.final_ranked ? <Empty>Chưa xếp hạng phiên cuối {fmtDate(data.end_day)}. Bảng hiện sau khi phiên cuối được xếp hạng.</Empty>
          : data.rows.length === 0 ? <Empty>Giải này không có người chơi trên bảng.</Empty> : (
            <DataTable
              label={`Bảng phiên cuối ${data.name}`} minWidth={900}
              cols={[
                { label: "Hạng", width: "7%" }, { label: "Người chơi", width: "25%" }, { label: "ROI", width: "10%", right: true }, { label: "Sụt giảm", width: "10%", right: true },
                { label: "Phiên có lệnh", width: "11%", right: true }, { label: "Giải", width: "22%" }, { label: "Thao tác", width: "15%", right: true, hidden: true },
              ]}
            >
              {data.rows.map((r) => {
                const name = r.nickname || r.login;
                const td = cx(TD, r.prize && "bg-event-soft/60");
                return (
                  <tr key={r.login}>
                    <td className={td}>{fmtInt(r.rank)}</td>
                    <td className={cx(td, "max-w-[260px]")}>
                      <span className="block truncate font-medium">{r.nickname || "—"}</span>
                      <span className="block truncate text-xs text-muted" title={r.login}>{r.login}</span>
                    </td>
                    <td className={cx(td, NUM, r.roi_pct > 0 ? "text-pos" : r.roi_pct < 0 ? "text-neg" : "text-ref")}>{fmtPct2(r.roi_pct)}</td>
                    <td className={cx(td, NUM)}>{fmtPct2(-r.max_drawdown_pct || 0)}</td>
                    <td className={cx(td, NUM)}>{fmtInt(r.active_sessions)}</td>
                    <td className={td}><PrizeCell r={r} /></td>
                    <td className={cx(td, NUM)}>
                      <span className="inline-flex gap-2">
                        <Btn aria-label={`Xem lệnh của ${name}`} onClick={() => setLogin(r.login)}>Lệnh</Btn>
                        {editable && <Btn aria-label={`${r.disqualified ? "Bỏ loại" : "Loại"} ${name}`} onClick={() => askDisqualify(r)}>{r.disqualified ? "Bỏ loại" : "Loại"}</Btn>}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </DataTable>
          )}
      </Panel>
      {login && <Orders key={login} code={code} login={login} onClose={() => setLogin(null)} />}
      <CeremonyAdmin data={data} onData={(d) => { setData(d); refresh(); }} />
    </>
  );
}

export function ContestsPage() {
  const { contests, refresh, refreshing } = useAdmin();
  const [picked, setPicked] = useState<string | null>(null);
  if (contests === null) {
    return <Panel title="Các giải"><LoadError message={refreshing ? "Đang tải lại danh sách giải…" : "Không tải được danh sách giải."} onRetry={refresh} /></Panel>;
  }
  if (contests.length === 0) return <Panel title="Các giải"><Empty>Chưa có giải nào. Tạo giải bằng scripts/contest.py create.</Empty></Panel>;
  // Mặc định mở giải chờ duyệt, không có thì giải đầu danh sách
  const current = contests.find((c) => c.code === picked) ?? contests.find((c) => c.status === "review") ?? contests[0];
  return (
    <>
      <Panel title="Các giải" note="Chọn một giải để xem bảng phiên cuối và lịch lễ">
        <DataTable
          label="Các giải" minWidth={680}
          cols={[{ label: "Giải", width: "30%" }, { label: "Thời gian", width: "28%" }, { label: "Trạng thái", width: "18%" }, { label: "Người tham gia", width: "12%", right: true }, { label: "Đã cộng gói", width: "12%", right: true }]}
        >
          {contests.map((c) => {
            const on = c.code === current.code;
            const td = cx(TD, on && "bg-attn-row");
            return (
              <tr key={c.code} className="cursor-pointer" onClick={() => setPicked(c.code)}>
                <td className={td}><button type="button" aria-pressed={on} onClick={(e) => { e.stopPropagation(); setPicked(c.code); }} className="cursor-pointer text-left font-medium">{c.name}</button></td>
                <td className={td}>{fmtDate(c.start_day)} – {fmtDate(c.end_day)}</td>
                <td className={td}><Dot tone={CONTEST_TONE[c.status]}>{c.status_label}</Dot></td>
                <td className={cx(td, NUM)}>{fmtInt(c.entrants)}</td>
                <td className={cx(td, NUM)}>{c.closed ? `${fmtInt(c.granted)}/${fmtInt(c.winners)}` : "—"}</td>
              </tr>
            );
          })}
        </DataTable>
      </Panel>
      <Review key={current.code} contest={current} />
    </>
  );
}
