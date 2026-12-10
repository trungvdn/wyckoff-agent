"use client";

// Hồ sơ cá nhân ở đầu thẻ Thông tin tài khoản: ảnh đại diện 64px kèm nút máy ảnh (tải ảnh từ máy hoặc chọn trong bộ có
// sẵn) và ô Tên hiển thị. Lưu xong phát PROFILE_CHANGED_EVENT để ảnh đại diện trên thanh trên cùng đổi ngay.
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { ProfileAvatar } from "@/components/account/ProfileAvatar";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { ApiError, updateAvatar, updateDisplayName } from "@/lib/api";
import { announceProfile, AVATAR_PRESETS, shrinkImage } from "@/lib/profile";
import type { ProfileResponse } from "@/lib/types";

const INPUT = "h-11 w-full min-w-0 rounded-lg border border-line-strong bg-sunken px-3 text-sm text-fg outline-none transition-colors focus:border-pos";

const errorText = (err: unknown, fallback: string) =>
  err instanceof ApiError ? err.message : err instanceof Error && err.message ? err.message : fallback;

/** Bảng chọn ảnh: tải từ máy, 8 ảnh có sẵn, về chữ viết tắt. Esc hoặc bấm ra ngoài thì đóng. */
function AvatarPicker({ profile, login, busy, onPick, onUpload, onClose }: {
  profile: ProfileResponse;
  login: string | null;
  busy: boolean;
  onPick: (preset: string | null) => void;
  onUpload: (file: File) => void;
  onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    const onDown = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) onClose(); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onDown); };
  }, [onClose]);
  const current = profile.avatar.kind === "preset" ? profile.avatar.preset : null;
  return (
    <div
      ref={box}
      role="dialog"
      aria-label="Đổi ảnh đại diện"
      className="absolute top-full left-0 z-30 mt-2 flex w-[288px] flex-col gap-3 rounded-xl border border-line-strong bg-raised p-3 shadow-2xl"
    >
      <input
        ref={file}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onUpload(f); }}
      />
      <Button variant="ghost" disabled={busy} onClick={() => file.current?.click()} className="w-full">
        Tải ảnh từ máy
      </Button>
      <div className="flex flex-col gap-2">
        <span className="text-xs text-muted">Hoặc chọn ảnh có sẵn</span>
        <div className="grid grid-cols-4 gap-2">
          {AVATAR_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              disabled={busy}
              aria-label={p.label}
              aria-pressed={current === p.id}
              onClick={() => onPick(p.id)}
              className={cx(
                "grid size-14 cursor-pointer place-items-center rounded-full border-2 p-0.5 transition-colors disabled:cursor-progress",
                current === p.id ? "border-pos" : "border-transparent hover:border-line-strong",
              )}
            >
              <ProfileAvatar profile={profile} login={login} presetId={p.id} className="size-full" />
            </button>
          ))}
        </div>
      </div>
      {profile.avatar.kind !== "initials" && (
        <button type="button" disabled={busy} onClick={() => onPick(null)} className="h-9 cursor-pointer rounded-lg text-sm text-muted transition-colors hover:bg-sunken hover:text-fg">
          Dùng chữ viết tắt
        </button>
      )}
      <p className="m-0 text-2xs text-muted">Ảnh tải lên được cắt vuông và thu nhỏ trên máy bạn trước khi gửi.</p>
    </div>
  );
}

export function ProfileEditor({ initial, login }: { initial: ProfileResponse; login: string | null }) {
  const ids = useId();
  const [profile, setProfile] = useState(initial);
  const [name, setName] = useState(initial.display_name ?? "");
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState<"name" | "avatar" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const dirty = name.trim().replace(/\s+/g, " ") !== (profile.display_name ?? "");

  function saved(next: ProfileResponse, message: string) {
    setProfile(next);
    announceProfile({ display_name: next.display_name, avatar: next.avatar });
    setNotice(message);
  }

  async function run(kind: "name" | "avatar", action: () => Promise<ProfileResponse>, message: string, fallback: string) {
    setBusy(kind);
    setError(null);
    setNotice(null);
    try {
      const next = await action();
      saved(next, message);
      return next;
    } catch (err) {
      setError(errorText(err, fallback));
      return null;
    } finally {
      setBusy(null);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const next = await run("name", () => updateDisplayName(name), "Đã lưu tên hiển thị.", "Không lưu được tên. Thử lại sau.");
    if (next) setName(next.display_name ?? "");
  }

  const pick = (preset: string | null) => {
    setPicking(false);
    void run("avatar", () => updateAvatar({ preset }), "Đã đổi ảnh đại diện.", "Không đổi được ảnh. Thử lại sau.");
  };
  const upload = (file: File) => {
    setPicking(false);
    void run("avatar", async () => updateAvatar({ image: await shrinkImage(file) }), "Đã đổi ảnh đại diện.", "Không tải được ảnh. Thử lại sau.");
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="relative flex-none self-start sm:self-center">
          <ProfileAvatar profile={profile} login={login} className={cx("size-16 border-2 border-avatar-rim text-xl", busy === "avatar" && "opacity-60")} />
          <button
            type="button"
            aria-label="Đổi ảnh đại diện"
            aria-expanded={picking}
            aria-haspopup="dialog"
            disabled={busy === "avatar"}
            onClick={() => setPicking((v) => !v)}
            className="absolute -right-1 -bottom-1 grid size-7 cursor-pointer place-items-center rounded-full border-2 border-surface bg-pos text-on-pos shadow transition-colors hover:bg-pos-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos disabled:cursor-progress"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" />
              <circle cx="12" cy="13" r="3.5" />
            </svg>
          </button>
          {picking && (
            <AvatarPicker profile={profile} login={login} busy={busy !== null} onPick={pick} onUpload={upload} onClose={() => setPicking(false)} />
          )}
        </div>
        <form onSubmit={(e) => void submit(e)} className="flex min-w-0 flex-1 flex-col gap-1">
          <label htmlFor={`${ids}-name`} className="text-xs text-muted">Tên hiển thị</label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id={`${ids}-name`}
              value={name}
              maxLength={profile.name_max}
              placeholder={login ? login.split("@")[0] : "Tên của bạn"}
              autoComplete="nickname"
              onChange={(e) => { setName(e.target.value); setNotice(null); }}
              className={INPUT}
            />
            <Button type="submit" disabled={!dirty || busy !== null} className="flex-none">
              {busy === "name" ? "Đang lưu…" : "Lưu thay đổi"}
            </Button>
          </div>
          <span className="text-xs text-muted">Hiện trên thanh trên cùng thay cho email. Để trống thì dùng tên đăng nhập.</span>
        </form>
      </div>
      {/* Dòng thông báo giữ chỗ cố định: lưu xong hay lỗi không đẩy phần dưới */}
      <p role={error ? "alert" : "status"} className={cx("m-0 min-h-5 text-sm", error ? "text-neg" : "text-pos")}>
        {error ?? notice ?? ""}
      </p>
    </div>
  );
}
