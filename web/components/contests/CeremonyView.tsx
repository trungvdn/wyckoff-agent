"use client";

// Trang lễ trao giải (#86 bước 7c, docs/contests.md#lịch-lễ): trước giờ lễ là màn LED với chữ admin đặt, đếm ngược,
// Nhắc tôi, nhân vật của mình; từ giờ lễ là hội trường 3D (#86 bước 7d, components/hall/), hết lễ thì xem lại.
import Link from "next/link";
import { useState } from "react";
import { AvatarStage } from "@/components/avatar/AvatarStage";
import { CeremonyHall } from "@/components/hall/CeremonyHall";
import { Card, Eyebrow } from "@/components/ui/Card";
import { defaultAvatar, type Avatar } from "@/lib/avatar";
import { CEREMONY_COLORS } from "@/lib/ceremony";
import { fmtCountdown, fmtInt, fmtMinSec, fmtWhen } from "@/lib/format";
import { AVATAR_HREF, CONTESTS_HREF, contestHref } from "@/lib/market";
import type { Ceremony, CeremonySpeech, CeremonyState, ContestProfile } from "@/lib/types";
import { RsvpButton, useCountdown } from "./CeremonyBanner";
import { SpeechForm } from "./SpeechForm";
import { ghostLink } from "./ContestsView";

function Led({ c }: { c: Ceremony }) {
  const col = CEREMONY_COLORS[c.palette] ?? CEREMONY_COLORS["tim-hong"];
  const left = useCountdown(c.status === "scheduled" ? c.starts_at : c.ends_at);
  return (
    <section
      aria-label="Màn hình sân khấu"
      className="flex flex-col items-center gap-2 rounded-2xl px-5 py-8 text-center sm:py-12"
      style={{ background: `radial-gradient(120% 90% at 50% 0%, ${col.to}, ${col.from})`, color: col.text,
        boxShadow: `inset 0 0 0 2px ${col.glow}66, 0 0 40px ${col.glow}33` }}
    >
      <p className="m-0 text-xs font-semibold tracking-[0.2em] uppercase opacity-80">{c.name}</p>
      <h1 className="m-0 text-3xl font-bold tracking-[0.08em] sm:text-5xl" style={{ textShadow: `0 0 18px ${col.glow}` }}>{c.title}</h1>
      {c.subtitle && <p className="m-0 text-base opacity-90 sm:text-lg">{c.subtitle}</p>}
      <p className="m-0 mt-3 text-sm opacity-85">{fmtWhen(c.starts_at)}</p>
      {c.status === "scheduled" && (
        <p className="m-0 font-mono text-2xl font-semibold tabular-nums sm:text-4xl" aria-live="off">
          {left == null ? "—" : fmtCountdown(left)}
        </p>
      )}
      {c.status === "live" && <p className="m-0 text-xl font-semibold">Đang diễn ra{left != null ? ` · còn ${fmtCountdown(left)}` : ""}</p>}
      {c.status === "ended" && <p className="m-0 text-xl font-semibold">Lễ đã kết thúc</p>}
      {c.status === "canceled" && <p className="m-0 text-xl font-semibold">Lễ đã hủy</p>}
    </section>
  );
}

export function CeremonyView({ code, name, state, avatar, gown = false, profile, seed, isAdmin, speech }: {
  code: string; name: string; state: CeremonyState; avatar: Avatar | null; gown?: boolean; profile: ContestProfile | null; seed: string;
  isAdmin: boolean; speech: CeremonySpeech | null;
}) {
  const [c, setC] = useState(state.ceremony);
  const me = avatar ?? defaultAvatar(profile?.nickname ?? seed);
  return (
    <main className="flex flex-col gap-4 sm:gap-5">
      <nav aria-label="Đường dẫn" className="flex gap-3 text-[13px]">
        <Link href={CONTESTS_HREF} className="text-muted hover:text-fg">← Giải đấu</Link>
        <Link href={contestHref(code)} className="text-muted hover:text-fg">{name}</Link>
      </nav>
      {state.show && state.ceremony ? (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h1 className="m-0 text-lg font-semibold">{state.ceremony.title} · {name}</h1>
            <span className="text-sm text-muted">{state.ceremony.status_label} · {fmtWhen(state.ceremony.starts_at)}</span>
          </div>
          <CeremonyHall key={`${state.ceremony.status}-${state.ceremony.starts_at}`} code={code} name={name} initial={state} isAdmin={isAdmin} />
        </>
      ) : c == null ? (
        <Card>
          <h1 className="m-0 text-lg font-semibold">Lễ trao giải {name}</h1>
          <p className="m-0 text-sm text-muted">Chưa có lịch lễ. Lịch được báo ở trang Giải đấu khi người vận hành đặt.</p>
        </Card>
      ) : (
        <>
          <Led c={c} />
          <div className="grid gap-4 sm:gap-5 wide:grid-cols-[minmax(0,1fr)_380px]">
            <Card labelledBy="cer-info-h" className="gap-3">
              <Eyebrow id="cer-info-h">Thông tin lễ</Eyebrow>
              {c.status === "scheduled" && (
                <p className="m-0 text-sm">
                  Lễ dài {fmtMinSec(c.duration_s)}. Bảng xếp hạng chung cuộc (đang đóng băng từ 5 phiên cuối) được công bố
                  trong lễ; người thắng lên sân khấu nhận huy chương (Hạng 1 nhận cúp) bằng nhân vật của mình, kể cả khi vắng
                  mặt; 3 hạng đầu có phần chia sẻ cảm nhận.
                </p>
              )}
              {c.status === "live" && (
                <p className="m-0 text-sm">
                  Lễ đang diễn ra; bảng xếp hạng chung cuộc công bố trong lễ.
                </p>
              )}
              {c.status === "ended" && (
                <p className="m-0 text-sm">Bảng xếp hạng chung cuộc đã công bố. <Link href={contestHref(code)} className="text-pos hover:underline">Xem bảng xếp hạng</Link>.</p>
              )}
              {c.status === "canceled" && <p className="m-0 text-sm text-muted">Lễ đã hủy. Nếu có lịch mới, trang Giải đấu sẽ báo.</p>}
              {c.status === "scheduled" && (
                <p className="m-0 text-sm text-muted">{fmtInt(c.rsvp_count)} người sẽ được nhắc (người bấm Nhắc tôi và người nhận giải).</p>
              )}
              <RsvpButton c={c} onChange={setC} />
            </Card>
            <Card labelledBy="cer-avatar-h" className="gap-3">
              <Eyebrow id="cer-avatar-h">Nhân vật của bạn ở hội trường</Eyebrow>
              <AvatarStage avatar={me} gown={gown} name={profile?.display ?? "Bạn"} pose={null} height={280} />
              <p className="m-0 text-[13px] text-muted">
                {avatar ? "Sửa được tới trước giờ lễ; trong lúc lễ diễn ra thì khóa." : "Đây là nhân vật mặc định. Tạo nhân vật để mọi người nhận ra bạn."}
              </p>
              {c.status !== "live" && <Link href={AVATAR_HREF} className={ghostLink}>{avatar ? "Sửa nhân vật" : "Tạo nhân vật"}</Link>}
            </Card>
          </div>
          {speech && c.status === "scheduled" && <SpeechForm code={code} initial={speech} />}
        </>
      )}
      <p className="m-0 text-xs text-muted">Tiền ảo, không phải lợi nhuận thực và không phải khuyến nghị mua bán.</p>
    </main>
  );
}
