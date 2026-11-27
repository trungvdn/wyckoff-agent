"use client";

// Trang tạo nhân vật (#86 bước 7b, docs/contests.md#nhân-vật): xem trước 3D, chọn màu da, kiểu và màu tóc, trang phục,
// màu trang phục, phụ kiện, huy chương đã nhận (docs/contests.md#huy-chương), thử động tác. Chỉ lưu lựa chọn; bảng tên
// là biệt danh giải đấu, sửa ngay ở đầu cột tùy chỉnh và lưu cùng nút Lưu nhân vật (mỗi giải đổi một lần).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AvatarStage } from "@/components/avatar/AvatarStage";
import type { Pose } from "@/components/avatar/buildAvatar";
import { errMessage } from "@/components/portfolio/OrderTicket";
import { Button } from "@/components/ui/Button";
import { Card, cx } from "@/components/ui/Card";
import { saveContestAvatar, setContestNickname } from "@/lib/api";
import {
  ACCS, AVATAR_PALETTE, CLOTH_LABELS, HAIR_LABELS, OUTFITS, SKIN_LABELS, STYLES,
  avatarBody, defaultAvatar, randomAvatar, sameAvatar, type Avatar, type AvatarMedal,
} from "@/lib/avatar";
import { MEDAL_STYLE } from "@/lib/ceremony";
import { CONTESTS_HREF } from "@/lib/market";
import type { ContestProfile } from "@/lib/types";

const chip = "inline-flex h-9 items-center rounded-lg border px-3 text-[13px] font-medium transition-colors";

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
      <legend className="mb-2 p-0 text-[13px] text-muted">{label}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}

function Swatches({ label, colors, names, value, onChange }: {
  label: string; colors: readonly string[]; names: string[]; value: number; onChange: (i: number) => void;
}) {
  return (
    <Group label={label}>
      {colors.map((c, i) => (
        <button
          key={c}
          type="button"
          aria-label={`${label}: ${names[i]}`}
          aria-pressed={value === i}
          title={names[i]}
          onClick={() => onChange(i)}
          className={cx(
            "size-9 rounded-full border-2 border-line-strong",
            value === i && "outline-3 outline-offset-2 outline-pos",
          )}
          style={{ backgroundColor: c }}
        />
      ))}
    </Group>
  );
}

function Choices<T extends string>({ label, options, value, onChange }: {
  label: string; options: [T, string][]; value: T; onChange: (v: T) => void;
}) {
  return (
    <Group label={label}>
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          onClick={() => onChange(v)}
          className={cx(chip, value === v ? "border-pos bg-pos-soft text-pos-hover" : "border-line-strong text-fg hover:border-muted")}
        >
          {text}
        </button>
      ))}
    </Group>
  );
}

export function AvatarEditor({ saved, profile, seed, locked = false, medals = [], nicknameLocked = false }: {
  saved: Avatar | null; profile: ContestProfile | null; seed: string;
  /** Đã đổi biệt danh trong giải hiện hành: ô biệt danh chỉ xem */
  nicknameLocked?: boolean;
  /** Lễ trao giải đang diễn ra (#86 bước 7c): không lưu được */
  locked?: boolean;
  /** Huy chương mình có, mới nhất trước */
  medals?: AvatarMedal[];
}) {
  const router = useRouter();
  const initial = saved ?? defaultAvatar(profile?.nickname ?? seed);
  const [base, setBase] = useState<Avatar>(initial);
  const [a, setA] = useState<Avatar>(initial);
  const [pose, setPose] = useState<{ kind: Pose; at: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(saved ? null : "Đây là nhân vật mặc định. Chỉnh rồi bấm Lưu để dùng ở lễ trao giải.");
  const [nickBase, setNickBase] = useState(profile?.nickname ?? "");
  const [nick, setNick] = useState(nickBase);
  const nickChanged = nick.trim() !== nickBase;
  const avatarChanged = !sameAvatar(a, base) || saved == null;   // chưa lưu lần nào: nhân vật mặc định chưa có trên server
  const dirty = avatarChanged || nickChanged;
  // Bảng tên đổi ngay khi gõ; chưa gõ gì thì tên công khai hiện tại (bị ẩn thì "Nhà đầu tư #<số>")
  const name = nickChanged && nick.trim() ? nick.trim() : profile?.display ?? "Bạn";

  function set<K extends keyof Avatar>(k: K, v: Avatar[K]) {
    setA((x) => ({ ...x, [k]: v }));
    setNotice(null);
    setError(null);
  }

  /** Lưu biệt danh trước (có thể bị từ chối: trùng, sai luật, đã đổi trong giải), rồi tới ngoại hình */
  async function save() {
    setBusy(true);
    setError(null);
    let nickSaved = false;
    try {
      if (nickChanged) {
        const r = await setContestNickname(nick.trim());
        setNickBase(r.nickname);
        setNick(r.nickname);
        nickSaved = true;
      }
      if (avatarChanged) {
        const r = await saveContestAvatar(avatarBody(a));
        setBase(r.avatar);
        setA(r.avatar);
      }
      setNotice(nickSaved && avatarChanged ? "Đã lưu biệt danh và nhân vật." : nickSaved ? "Đã lưu biệt danh." : "Đã lưu nhân vật.");
      router.refresh();
    } catch (err) {
      setError(errMessage(err, nickChanged && !nickSaved ? "Không lưu được biệt danh." : "Không lưu được nhân vật.").message);
      if (nickSaved) router.refresh();   // biệt danh đã lưu dù ngoại hình lỗi
    } finally {
      setBusy(false);
    }
  }

  function discard() {
    setA(base);
    setNick(nickBase);
    setNotice(null);
    setError(null);
  }

  return (
    <main className="flex flex-col gap-4 sm:gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <nav aria-label="Đường dẫn" className="mb-1 text-[13px]"><Link href={CONTESTS_HREF} className="text-muted hover:text-fg">← Giải đấu</Link></nav>
          <h1 className="m-0 text-lg font-semibold">Nhân vật của bạn</h1>
          <p className="m-0 text-sm text-muted">Dùng ở hội trường lễ trao giải. Sửa lúc nào cũng được.</p>
        </div>
        <Button variant="ghost" onClick={() => { setA({ ...randomAvatar(), medal: a.medal, medal_kind: a.medal_kind }); setNotice(null); }}>Ngẫu nhiên</Button>
      </div>
      <Card className="gap-4">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-2">
            <AvatarStage avatar={a} name={name} pose={pose} />
            <div className="flex flex-wrap gap-2">
              {([["wave", "Vẫy tay"], ["clap", "Vỗ tay"], ["cup", "Nâng cúp"]] as [Pose, string][]).map(([k, t]) => (
                <Button key={k} variant="ghost" onClick={() => setPose({ kind: k, at: performance.now() })}>{t}</Button>
              ))}
            </div>
            {profile?.hidden && (
              <p className="m-0 text-[13px] text-muted">Biệt danh đang bị ẩn: bảng tên hiện <b className="font-semibold text-fg">{profile.display}</b>.</p>
            )}
          </div>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="avatar-nickname" className="text-[13px] text-muted">Biệt danh giải đấu</label>
              <input id="avatar-nickname" value={nick} maxLength={20} autoComplete="off" spellCheck={false}
                disabled={nicknameLocked} aria-describedby="avatar-nickname-hint" placeholder="Ví dụ: Lua_mua"
                onChange={(e) => { setNick(e.target.value); setNotice(null); setError(null); }}
                className="h-10 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-fg placeholder:text-faint focus:border-pos focus:outline-none disabled:cursor-not-allowed disabled:opacity-60" />
              <p id="avatar-nickname-hint" className="m-0 text-xs text-muted">
                {nicknameLocked
                  ? "Bạn đã đổi biệt danh trong giải này; đổi lại được từ giải sau."
                  : "3 – 20 ký tự: chữ, số, dấu gạch dưới. Hiện trên bảng xếp hạng và bảng tên; mỗi giải đổi được một lần."}
              </p>
            </div>
            <Swatches label="Màu da" colors={AVATAR_PALETTE.skin} names={SKIN_LABELS} value={a.skin} onChange={(v) => set("skin", v)} />
            <Choices label="Kiểu tóc" options={STYLES} value={a.style} onChange={(v) => set("style", v)} />
            <Swatches label="Màu tóc" colors={AVATAR_PALETTE.hair} names={HAIR_LABELS} value={a.hair} onChange={(v) => set("hair", v)} />
            <Choices label="Trang phục" options={OUTFITS} value={a.outfit} onChange={(v) => set("outfit", v)} />
            <Swatches label="Màu trang phục" colors={AVATAR_PALETTE.cloth} names={CLOTH_LABELS} value={a.cloth} onChange={(v) => set("cloth", v)} />
            <Choices label="Phụ kiện" options={ACCS} value={a.acc} onChange={(v) => set("acc", v)} />
            {medals.length > 0 ? (
              <Choices label="Huy chương đeo trên ngực" value={a.medal ?? ""}
                options={[["", "Không đeo"], ...medals.map((m): [string, string] => [m.code, `${MEDAL_STYLE[m.kind].label} · ${m.contest}`])]}
                onChange={(v) => {
                  const m = medals.find((x) => x.code === v);
                  setA((x) => ({ ...x, medal: m?.code ?? null, medal_kind: m?.kind }));
                  setNotice(null);
                  setError(null);
                }} />
            ) : (
              <p className="m-0 text-[13px] text-muted">Nhận giải ở một giải đấu để có huy chương đeo trên nhân vật.</p>
            )}
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
              {(!sameAvatar(a, base) || nickChanged) && <Button variant="ghost" disabled={busy} onClick={discard}>Bỏ thay đổi</Button>}
              <Button disabled={busy || !dirty || locked} onClick={() => void save()}>{busy ? "Đang lưu…" : "Lưu nhân vật"}</Button>
            </div>
            {locked && <p role="note" className="m-0 text-sm text-event">Lễ trao giải đang diễn ra: lưu nhân vật được sau khi lễ kết thúc.</p>}
            {notice && <p role="status" className="m-0 text-sm text-muted">{notice}</p>}
            {error && <p role="alert" className="m-0 text-sm text-neg">{error}</p>}
          </div>
        </div>
      </Card>
    </main>
  );
}
