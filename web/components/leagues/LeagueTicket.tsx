// Thẻ mời xem trước ở trang Tạo giải nhóm (#102): khiên có cánh trên nền biểu đồ, lịch, luật chính. Phần hình luôn tối ở mọi
// giao diện (`.lg-stage` trong app/contest.css). Hình nền tính sẵn, cố định, không phải dữ liệu thị trường.
import { ChartPie, Clock3, Users, Wallet, type LucideIcon } from "lucide-react";
import { useId } from "react";
import { Crest, TONE_VAR } from "@/components/contests/month/Crest";
import { LEAGUE_CRESTS } from "./leagueUi";

const r1 = (x: number) => Math.round(x * 10) / 10;
const RAYS = Array.from({ length: 22 }, (_, i) => `M${i * 26 - 65} 227 210 99`).join("");
const FLOOR = Array.from({ length: 10 }, (_, i) => `M0 ${124 + i * i * 1.5}H420`).join("");
const CANDLES = Array.from({ length: 25 }, (_, i) => ({ x: i * 18 - 4, y: r1(80 + Math.sin(i * 0.54) * 24 + Math.cos(i * 0.87) * 16), h: 10 + ((i * 17) % 39) }));
const STARS = Array.from({ length: 63 }, (_, i) => ({ x: (i * 187) % 419, y: 8 + ((i * 83) % 167), r: r1(0.5 + (i % 3) * 0.31), o: r1(0.15 + (i % 4) * 0.12) }));
const WING = "M3 24 60 38 62 49 21 39ZM16 44 62 54 64 64 33 57ZM32 62 64 69 72 81 48 74Z";

function Scene() {
  return (
    <svg viewBox="0 0 420 226" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="absolute inset-0 -z-10 size-full">
      <path d={RAYS + FLOOR} fill="none" stroke="var(--color-pos)" opacity=".12" />
      <path d={CANDLES.map((k) => `M${k.x} ${r1(k.y - 9)}v${k.h + 18}`).join("")} fill="none" stroke="var(--color-pos-hover)" opacity=".18" />
      {CANDLES.map((k) => <rect key={k.x} x={k.x - 4} y={k.y} width="8" height={k.h} fill="var(--color-pos)" opacity=".12" />)}
      {STARS.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="var(--color-stage-fg-2)" opacity={s.o} />)}
    </svg>
  );
}

function Sigil({ crest }: { crest: number }) {
  const id = `wing-${useId().replace(/[^\w-]/g, "")}`;
  const { emblem, tone } = LEAGUE_CRESTS[crest] ?? LEAGUE_CRESTS[3];
  return (
    <div className="relative mx-auto mt-1.5 grid h-[106px] w-[212px] place-items-center sm:h-28" style={{ color: TONE_VAR[tone] }}>
      <svg viewBox="0 0 212 112" aria-hidden="true" className="absolute inset-0 -z-10 size-full">
        <linearGradient id={id} x1="0" x2="1"><stop stopColor="currentColor" stopOpacity=".1" /><stop offset="1" stopColor="currentColor" /></linearGradient>
        <path d={WING} fill={`url(#${id})`} />
        <path d={WING} fill={`url(#${id})`} transform="translate(212) scale(-1 1)" />
        <circle cx="106" cy="56" r="48" fill="none" stroke="currentColor" opacity=".35" strokeDasharray="2 5" />
      </svg>
      <Crest emblem={emblem} tone={tone} className="h-[95px] w-[91px] drop-shadow-[0_6px_10px_rgb(0_0_0/.6)]" />
    </div>
  );
}

function Prop({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 text-xs sm:text-[13px]">
      <dt className="flex items-center gap-2 text-muted"><Icon className="size-4 flex-none" strokeWidth={1.8} aria-hidden="true" />{label}</dt>
      <dd className="m-0 text-right text-[13px] font-medium text-fg sm:text-sm">{children}</dd>
    </div>
  );
}

export interface TicketInfo {
  name: string; crest: number; format: string; owner: string; note: string;
  start: string; end: string; sessions: string;
  members: string; capital: string; weight: string; late: string;
}

export function LeagueTicket({ t }: { t: TicketInfo }) {
  return (
    <div className="lg-ticket overflow-hidden rounded-[11px] border border-line-strong bg-sunken tabular-nums">
      <div className="lg-stage relative isolate overflow-hidden px-3.5 pt-[15px] pb-5 text-center">
        <Scene />
        <p className="m-0 flex items-center justify-center gap-2 text-[11px] font-semibold tracking-[1px] whitespace-nowrap uppercase min-[361px]:tracking-[2px] before:h-px before:w-[21px] before:bg-pos/50 after:h-px after:w-[21px] after:bg-pos/50">Paper2Pro · Giải nhóm</p>
        <Sigil crest={t.crest} />
        <h3 className="m-0 text-[21px] leading-tight font-semibold tracking-tight wrap-anywhere text-stage-fg sm:text-[23px]">{t.name}</h3>
        <p className="m-0 mt-1.5 flex flex-wrap justify-center gap-x-3 text-[13px]">
          <span>{t.format}</span>{t.owner && <><span aria-hidden="true">·</span><span className="wrap-anywhere">Chủ phòng {t.owner}</span></>}
        </p>
        {t.note && <p className="m-0 mt-1.5 text-[13px] wrap-anywhere whitespace-pre-wrap text-stage-fg italic">{t.note}</p>}
      </div>
      <div className="flex items-center justify-between gap-1 px-2.5 py-3.5 min-[361px]:px-3.5 sm:px-[18px] sm:pt-4 sm:pb-[19px]">
        <p className="m-0 text-xs text-muted">Khai mạc<b className="mt-0.5 block text-xs font-semibold text-fg min-[361px]:text-sm sm:text-base">{t.start}</b></p>
        <div className="mx-1 max-w-[110px] min-w-[58px] flex-1 text-center text-xs text-pos sm:mx-1.5">
          {t.sessions}
          <svg viewBox="0 0 86 10" preserveAspectRatio="none" aria-hidden="true" className="mt-0.5 block h-[11px] w-full" stroke="currentColor" fill="none">
            <path d="M4 5H80" strokeDasharray="3 3" /><circle cx="4" cy="5" r="3" fill="currentColor" stroke="none" /><path d="M79 1l5 4-5 4" />
          </svg>
        </div>
        <p className="m-0 text-right text-xs text-muted">Kết thúc<b className="mt-0.5 block text-xs font-semibold text-fg min-[361px]:text-sm sm:text-base">{t.end}</b></p>
      </div>
      <div className="lg-seam" aria-hidden="true" />
      <dl className="m-0 grid gap-3 px-2.5 py-3.5 min-[361px]:px-3.5 sm:px-[18px] sm:py-[15px]">
        <Prop icon={Users} label="Thành viên">{t.members}</Prop>
        <Prop icon={Wallet} label="Vốn ảo mỗi người">{t.capital}</Prop>
        <Prop icon={ChartPie} label="Tối đa mỗi mã">{t.weight}</Prop>
        <Prop icon={Clock3} label="Hạn tham gia">{t.late}</Prop>
      </dl>
    </div>
  );
}
