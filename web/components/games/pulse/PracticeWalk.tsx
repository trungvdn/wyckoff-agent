"use client";

// Vườn tập của Dự Đoán Phiên Mai (#103): gieo cho 3 phiên thật đã qua (giấu ngày tới khi trời sáng), chấm ngay, không cộng Hạt Mầm.
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { ApiError, getPulsePractice } from "@/lib/api";
import { fmtDate, fmtInt } from "@/lib/format";
import { harvestOf, type PulsePlots, type PulsePractice } from "@/lib/games/pulse";
import { GardenHud } from "./GardenHud";
import { RevealBoard } from "./RevealBoard";
import { SowBoard } from "./SowBoard";
import { GHOST, PRIMARY } from "./styles";

export function PracticeWalk({ streak, seeds, home, onHome }: { streak: number; seeds: number; home: string; onHome: () => void }) {
  const [walk, setWalk] = useState<PulsePractice | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sown, setSown] = useState<PulsePlots[]>([]);
  const [at, setAt] = useState(0);
  const [lit, setLit] = useState(false);

  const load = useCallback((signal?: AbortSignal) => {
    getPulsePractice(signal).then((w) => { setWalk(w); setSown([]); setAt(0); setLit(false); window.scrollTo({ top: 0 }); }).catch((err: unknown) => {
      if (!signal?.aborted) setError(err instanceof ApiError ? err.message : "Không mở được vườn tập, thử lại sau.");
    });
  }, []);
  useEffect(() => {
    const ac = new AbortController();
    load(ac.signal);
    return () => ac.abort();
  }, [load]);

  if (error || (walk && !walk.rounds.length)) {
    return (
      <Card className="mx-auto w-full max-w-[640px]">
        <p className="m-0 text-sm text-fg-2">{error ?? "Chưa đủ dữ liệu phiên cũ để mở vườn tập."}</p>
        <div className="flex gap-2">
          {error && <Button onClick={() => { setError(null); load(); }}>Thử lại</Button>}
          <Button variant="ghost" onClick={onHome}>Về vườn</Button>
        </div>
      </Card>
    );
  }
  if (!walk) return <BoardSkeleton />;

  const total = walk.rounds.length;
  if (at >= total) {
    const rows = walk.rounds.map((r, i) => ({ day: r.day, mine: harvestOf(sown[i], r.win!, walk.yields), machine: r.machine ? harvestOf(r.machine.plots, r.win!, walk.yields) : 0 }));
    const mine = rows.reduce((a, r) => a + r.mine, 0), machine = rows.reduce((a, r) => a + r.machine, 0);
    return (
      <div className="flex flex-col gap-2 lg:gap-3">
        <GardenHud title="Vườn tập" streak={streak} seeds={seeds} />
        <section aria-labelledby="walk-end" className="game-card mx-auto flex w-full max-w-[760px] animate-game-rise flex-col gap-4 rounded-2xl p-4 text-center sm:p-7">
          <h1 id="walk-end" className="m-0 text-[28px] leading-tight font-bold text-balance text-fg sm:text-[34px]">
            {mine > machine ? "Bạn gieo khéo hơn hệ thống" : mine === machine ? "Ngang tay hệ thống" : mine >= machine - 8 ? "Sát nút hệ thống" : "Hệ thống hái nhiều hơn"}
          </h1>
          <ul className="m-0 grid list-none gap-1.5 p-0 text-left tabular-nums">
            {[...rows.map((r) => ({ ...r, name: `Phiên ${fmtDate(r.day)}` })), { name: "Tất cả", mine, machine }].map((r, i) => (
              <li key={r.name} className={cx("flex items-center gap-3 rounded-xl bg-sunken px-3.5 py-2.5 text-[15px] text-fg-2", i === rows.length && "font-semibold")}>
                <span className="flex-1 text-fg">{r.name}</span>
                <span>bạn <b className="text-pos">+{fmtInt(r.mine)}</b></span>
                <span><span className="max-sm:hidden">hệ thống</span><span className="sm:hidden">máy</span> <b className="text-fg">+{fmtInt(r.machine)}</b></span>
              </li>
            ))}
          </ul>
          <p className="m-0 text-[15px] text-fg-2">Vườn tập không cộng Hạt Mầm. Ba phiên thì may rủi còn nhiều, gieo lâu mới thấy ai khéo.</p>
          <div className="flex flex-col justify-center gap-2 sm:flex-row">
            <button type="button" autoFocus onClick={onHome} className={PRIMARY}>{home}</button>
            <button type="button" onClick={() => { setWalk(null); load(); }} className={cx(GHOST, "sm:flex-none sm:self-center")}>Tập thêm</button>
          </div>
        </section>
      </div>
    );
  }

  const r = walk.rounds[at];
  const plots = sown[at];
  return (
    <div className="flex flex-col gap-2 lg:gap-3">
      <GardenHud title={plots && lit ? `Phiên thật ${fmtDate(r.day)}` : `Vườn tập ${at + 1}/${total}`} streak={streak} seeds={seeds} />
      {plots
        ? <RevealBoard key={`r${at}`} beds={walk.beds} yields={walk.yields} round={{ ...r, plots }} next={at + 1 < total ? "Phiên sau" : "Xem tổng kết"}
            onSettled={() => setLit(true)} onNext={() => { setLit(false); setAt(at + 1); window.scrollTo({ top: 0 }); }} />
        : <SowBoard key={`s${at}`} beds={walk.beds} yields={walk.yields} strip={r.strip} submit="Chờ trời sáng"
            onSubmit={(p) => { setSown([...sown, p]); window.scrollTo({ top: 0 }); }} onCancel={onHome} />}
    </div>
  );
}

export function BoardSkeleton() {
  return (
    <div className="flex flex-col gap-2 lg:gap-3" aria-busy="true" aria-label="Đang tải khu vườn">
      <Skeleton className="h-[52px] w-full rounded-2xl" />
      <div className="grid gap-2 lg:grid-cols-2 lg:gap-3"><Skeleton className="h-[360px] w-full rounded-2xl lg:h-[470px]" /><Skeleton className="h-[360px] w-full rounded-2xl lg:h-[470px]" /></div>
      <Skeleton className="h-32 w-full rounded-2xl" />
    </div>
  );
}
