"use client";

// Hộp Chỉnh sửa hồ sơ: ảnh đại diện (tải từ máy, 8 huy hiệu khiên như giải nhóm, chữ viết tắt) và tên hiển thị. Chọn ảnh chỉ là xem trước,
// bấm Lưu mới gửi; Hủy thì không đổi gì. Lưu xong phát PROFILE_CHANGED_EVENT để tên, ảnh ở menu đổi ngay.
import { useId, useRef, useState, type FormEvent } from "react";
import { ProfileAvatar } from "@/components/account/ProfileAvatar";
import { Crest } from "@/components/contests/month/Crest";
import { PillButton, SETTINGS_INPUT, SettingsDialog } from "@/components/settings/SettingsUi";
import { cx } from "@/components/ui/Card";
import { ApiError, updateAvatar, updateDisplayName } from "@/lib/api";
import { announceProfile, AVATAR_PRESETS, shrinkImage } from "@/lib/profile";
import type { ProfileResponse, UserProfile } from "@/lib/types";

/** Ảnh vừa chọn, chưa lưu. `image` là base64 JPEG đã cắt vuông 160px. */
type AvatarDraft = { preset: string | null } | { image: string };

const errorText = (err: unknown, fallback: string) =>
  err instanceof ApiError ? err.message : err instanceof Error && err.message ? err.message : fallback;
const clean = (s: string) => s.trim().replace(/\s+/g, " ");

function previewOf(profile: ProfileResponse, name: string, draft: AvatarDraft | null): UserProfile {
  const display_name = clean(name) || null;
  if (!draft) return { display_name, avatar: profile.avatar };
  if ("image" in draft) return { display_name, avatar: { kind: "image", preset: null, url: `data:image/jpeg;base64,${draft.image}` } };
  return { display_name, avatar: { kind: draft.preset ? "preset" : "initials", preset: draft.preset, url: null } };
}

export function ProfileDialog({ profile: initial, login, onSaved, onClose }: {
  profile: ProfileResponse;
  login: string | null;
  onSaved: (next: ProfileResponse) => void;
  onClose: () => void;
}) {
  const ids = useId();
  const file = useRef<HTMLInputElement>(null);
  const [profile, setProfile] = useState(initial);
  const [name, setName] = useState(initial.display_name ?? "");
  const [draft, setDraft] = useState<AvatarDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const preview = previewOf(profile, name, draft);
  const renamed = clean(name) !== (profile.display_name ?? "");
  const current = preview.avatar.kind === "preset" ? preview.avatar.preset : null;

  async function pickFile(f: File) {
    setError(null);
    try {
      setDraft({ image: await shrinkImage(f) });
    } catch (err) {
      setError(errorText(err, "Không đọc được ảnh này."));
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!draft && !renamed) return onClose();
    setBusy(true);
    setError(null);
    const keep = (next: ProfileResponse) => {
      setProfile(next);
      announceProfile({ display_name: next.display_name, avatar: next.avatar });
      onSaved(next);
    };
    try {
      if (draft) {
        keep(await updateAvatar(draft));
        setDraft(null);   // ảnh đã lưu: nếu lưu tên lỗi thì lần thử lại không gửi lại ảnh
      }
      if (renamed) keep(await updateDisplayName(name));
      onClose();
    } catch (err) {
      setError(errorText(err, "Không lưu được hồ sơ. Thử lại sau."));
      setBusy(false);
    }
  }

  return (
    <SettingsDialog title="Chỉnh sửa hồ sơ" onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <div className="flex items-center gap-3.5">
          <ProfileAvatar profile={preview} login={login} className="size-14 text-lg font-semibold" />
          <div className="flex flex-wrap gap-2">
            <PillButton disabled={busy} onClick={() => file.current?.click()}>Tải ảnh từ máy</PillButton>
            {preview.avatar.kind !== "initials" && (
              <PillButton disabled={busy} onClick={() => setDraft({ preset: null })}>Dùng chữ viết tắt</PillButton>
            )}
          </div>
          <input
            ref={file}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            aria-label="Tải ảnh đại diện từ máy"
            tabIndex={-1}
            className="sr-only"
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void pickFile(f); }}
          />
        </div>
        <div role="group" aria-label="Huy hiệu có sẵn" className="grid grid-cols-4 gap-2 sm:grid-cols-8 sm:gap-1.5">
          {AVATAR_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              disabled={busy}
              aria-label={p.name}
              aria-pressed={current === p.id}
              onClick={() => setDraft({ preset: p.id })}
              className={cx(
                "grid aspect-square w-full cursor-pointer place-items-center rounded-[9px] border transition-colors disabled:cursor-progress max-sm:aspect-[1.25]",
                current === p.id ? "border-fg bg-raised" : "border-line-strong bg-sunken hover:border-muted",
              )}
            >
              <Crest emblem={p.emblem} tone={p.tone} className="size-[30px] max-sm:size-11" />
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${ids}-name`}>Tên hiển thị</label>
          <input
            id={`${ids}-name`}
            value={name}
            maxLength={profile.name_max}
            placeholder={login ? login.split("@")[0] : "Tên của bạn"}
            autoComplete="nickname"
            onChange={(e) => setName(e.target.value)}
            className={SETTINGS_INPUT}
          />
        </div>
        {error && <p role="alert" className="m-0 text-neg">{error}</p>}
        <div className="flex items-center justify-between gap-3">
          <PillButton disabled={busy} onClick={onClose}>Hủy</PillButton>
          <PillButton type="submit" variant="primary" disabled={busy}>{busy ? "Đang lưu…" : "Lưu"}</PillButton>
        </div>
      </form>
    </SettingsDialog>
  );
}
