"use client";

// Hai khối cuối tab Đổi quà (#103): bốn Thử thách cho Giọt Sương kèm số đã nhận hôm nay, và Sổ Giọt Sương (mỗi lần nhận, mỗi lần đổi, số còn lại).
import Link from "next/link";
import { useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtInt, fmtSignedInt } from "@/lib/format";
import type { DewBook, SeedWallet } from "@/lib/games/arcade";
import { GameCover } from "./art/GameCover";
import { DewPips } from "./DewPips";
import { GAMES } from "./games";
import { ACTION, HEAD, HEADING } from "./styles";

/** Điều kiện nhận giọt, khớp DEW_* ở wyckoff/arcade.py */
const HOW: Record<string, string> = { order: "Mỗi phiên đạt được 1 giọt", duel: "1, 2 hoặc 3 giọt theo bot bạn thắng", cycle: "1 đến 3 giọt theo danh hiệu", compass: "1, 2 hoặc 3 giọt từ 65, 75, 85 điểm" };
const SHORT = 4;

export function DewEarn({ wallet, today }: { wallet: SeedWallet; today: Record<string, number> }) {
  const full = wallet.dew_today >= wallet.dew_cap;
  return (
    <section aria-labelledby="dew-earn">
      <div className={cx(HEAD, "max-sm:flex-col max-sm:items-start max-sm:gap-1")}>
        <h2 id="dew-earn" tabIndex={-1} className={cx(HEADING, "scroll-mt-44 focus:outline-none")}>Kiếm Giọt Sương hôm nay</h2>
        <p className="m-0 flex items-center gap-2.5 text-sm text-muted tabular-nums">
          {full ? `Đã đủ ${fmtInt(wallet.dew_cap)} giọt hôm nay` : `${fmtInt(wallet.dew_today)} trên ${fmtInt(wallet.dew_cap)} giọt hôm nay`}
          <DewPips total={wallet.dew_cap} have={wallet.dew_today} label={`Hôm nay nhận ${fmtInt(wallet.dew_today)} trên ${fmtInt(wallet.dew_cap)} giọt`} />
        </p>
      </div>
      <ul className="m-0 list-none p-0">
        {GAMES.filter((g) => g.challenge).map((g) => (
          <li key={g.id} className="art-card grid min-h-16 grid-cols-[60px_minmax(0,1fr)_auto] items-center gap-3.5 border-line py-3 not-first:border-t sm:grid-cols-[76px_minmax(0,1fr)_auto]">
            <GameCover id={g.id} className="aspect-[1.2] rounded-[9px]" />
            <div>
              <h3 className="m-0 text-base leading-snug font-semibold text-fg">{g.name}</h3>
              <p className="m-0 text-sm text-fg-2 tabular-nums">{today[g.id] ? `Hôm nay đã nhận ${fmtInt(today[g.id])} giọt` : HOW[g.id]}</p>
            </div>
            {today[g.id] || full ? <span className="text-[13px] text-muted">Mai nhận tiếp</span>
              : <Link href={g.href} aria-label={`Vào chơi ${g.name}`} className={cx(ACTION, "no-underline")}>Vào chơi</Link>}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function DewLedger({ book, total }: { book: DewBook; total: number }) {
  const [all, setAll] = useState(false);
  const cols = "grid grid-cols-[82px_minmax(0,1fr)_34px_52px] items-center gap-2.5 sm:grid-cols-[92px_minmax(0,1fr)_44px_60px] sm:gap-3.5";
  return (
    <section aria-labelledby="dew-book">
      <div className={HEAD}>
        <h2 id="dew-book" className={HEADING}>Sổ Giọt Sương</h2>
        {total > 0 && <p className="m-0 text-right text-sm text-muted tabular-nums">Đã nhận tổng cộng {fmtInt(total)} giọt</p>}
      </div>
      {book.rows.length === 0 ? (
        <p className="m-0 max-w-[52ch] py-6 text-fg-2">Chưa có dòng nào. Mỗi giọt nhận được và mỗi lần đổi quà sẽ ghi ở đây, kèm số còn lại.</p>
      ) : (
        <>
          <div aria-hidden className={cx(cols, "min-h-8.5 text-[13px] text-muted")}><span>Ngày</span><span>Nội dung</span><span /><span className="text-right">Còn lại</span></div>
          <ol id="dew-book-rows" className="m-0 list-none p-0 tabular-nums">
            {book.rows.slice(0, all ? undefined : SHORT).map((r, i) => (
              <li key={book.count - i} className={cx(cols, "min-h-13 border-t border-line py-1.5 text-[15px]")}>
                <time dateTime={r.day} className="text-sm text-muted">{fmtDate(r.day)}</time>
                <span className="text-fg-2">{r.text}</span>
                <b className={cx("text-right", r.amount > 0 ? "text-dew" : "text-fg")}>{fmtSignedInt(r.amount)}</b>
                <span className="text-right text-muted"><span className="sr-only">Còn lại </span>{fmtInt(r.left)}</span>
              </li>
            ))}
          </ol>
          {all && book.count > book.rows.length && <p className="m-0 border-t border-line pt-3 text-sm text-muted">Sổ hiện {fmtInt(book.rows.length)} dòng gần nhất trên {fmtInt(book.count)} dòng.</p>}
          {book.rows.length > SHORT && (
            <button type="button" aria-expanded={all} aria-controls="dew-book-rows" onClick={() => setAll(!all)} className="min-h-11 cursor-pointer font-semibold text-pos hover:underline">{all ? "Thu gọn" : "Xem cả sổ"}</button>
          )}
        </>
      )}
    </section>
  );
}
