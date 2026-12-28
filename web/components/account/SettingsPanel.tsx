"use client";

// Cài đặt cá nhân (#73): giao diện Tối, Sáng, Theo hệ thống. Chọn là áp ngay trên trang rồi lưu theo tài khoản;
// API chép lựa chọn vào cookie để lần tải sau layout gốc đặt đúng bộ màu trước khi vẽ. Chỗ cho tùy chọn cá nhân về sau.
// Trợ lý ảo góc màn hình (nút Paper2Pro Lắng Nghe) lưu ở máy này (localStorage, lib/support.ts), không theo tài khoản.
// Bố cục menu bỏ từ 10/12/2026: menu luôn là hàng ngang trên cùng.
// Chống giật: chọn là áp ngay, không khóa nút trong lúc lưu; bấm liên tục thì chỉ lần cuối được giữ.
import { Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { SettingsSection } from "@/components/settings/SettingsUi";
import { cx } from "@/components/ui/Card";
import { Toggle } from "@/components/ui/Toggle";
import { ApiError, getUserSettings, updateUserSettings } from "@/lib/api";
import { getSupportHidden, setSupportHidden, subscribeSupport } from "@/lib/support";
import { applyChoice, THEME_CHOICES, type ThemeChoice } from "@/lib/theme";

const ICONS: Record<ThemeChoice, LucideIcon> = { dark: Moon, light: Sun, system: Monitor };

/** Trợ lý ảo góc màn hình (nút Paper2Pro Lắng Nghe: góp ý, hỏi đáp): ẩn hay hiện, lưu trên máy này. */
function SupportToggle() {
  const hidden = useSyncExternalStore(subscribeSupport, getSupportHidden, () => false);
  return (
    <SettingsSection title="Hỗ trợ" hint="Lưu trên máy này. Ẩn xong vẫn có thể bật lại tại đây.">
      <Toggle
        label="Hiển thị trợ lý ảo góc màn hình"
        checked={!hidden}
        onChange={(on) => setSupportHidden(!on)}
        className="py-2 text-sm"
      />
    </SettingsSection>
  );
}

export function SettingsPanel({ initial }: { initial: ThemeChoice }) {
  const [theme, setTheme] = useState<ThemeChoice>(initial);
  const [saved, setSaved] = useState<ThemeChoice>(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);   // lần chọn mới nhất: kết quả của lần cũ về sau thì bỏ

  // Lựa chọn trong tài khoản là gốc: cookie của máy này có thể cũ (đổi ở máy khác)
  useEffect(() => {
    const ctl = new AbortController();
    getUserSettings(ctl.signal)
      .then((s) => {
        if (seq.current) return;   // người dùng đã chọn trước khi tải xong: giữ lựa chọn đó
        setTheme(s.theme);
        setSaved(s.theme);
        applyChoice(s.theme);
      })
      .catch((err: unknown) => {
        if (err instanceof ApiError) setError(err.message);
      });
    return () => ctl.abort();
  }, []);

  async function choose(next: ThemeChoice) {
    if (next === theme) return;
    const mine = ++seq.current;
    setTheme(next);
    applyChoice(next);
    setBusy(true);
    setError(null);
    try {
      const s = await updateUserSettings({ theme: next });
      if (mine === seq.current) setSaved(s.theme);
    } catch (err) {
      if (mine !== seq.current) return;
      // Không lưu được: trả về lựa chọn đã lưu để trang khớp với lần tải sau
      setTheme(saved);
      applyChoice(saved);
      setError(err instanceof ApiError ? err.message : "Không lưu được cài đặt. Thử lại sau.");
    } finally {
      if (mine === seq.current) setBusy(false);
    }
  }

  return (
    <>
      <SettingsSection
        title="Chủ đề"
        // Lỗi và trạng thái lưu thay ngay dòng chú thích nên không đẩy nhóm bên dưới
        hint={error ? <span role="alert" className="text-neg">{error}</span>
          : <span role="status">{busy ? "Đang lưu…" : "Áp dụng trên mọi thiết bị bạn đăng nhập. Khi in trang luôn dùng nền sáng."}</span>}
      >
        <fieldset className="m-0 border-0 px-0 py-[18px]">
          <legend className="sr-only">Chọn chủ đề</legend>
          <div className="grid grid-cols-3 gap-2 md:gap-3">
            {THEME_CHOICES.map((c) => {
              const Icon = ICONS[c.id];
              return (
                <label
                  key={c.id}
                  className={cx(
                    "flex cursor-pointer flex-col items-center gap-2.5 rounded-[10px] border px-1 py-[15px] text-center text-xs transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-pos md:text-sm",
                    theme === c.id ? "border-fg bg-raised" : "border-line hover:bg-raised",
                  )}
                >
                  <input type="radio" name="theme" value={c.id} checked={theme === c.id} onChange={() => void choose(c.id)} className="sr-only" />
                  <Icon aria-hidden="true" className="size-[18px]" strokeWidth={1.7} />
                  {c.label}
                </label>
              );
            })}
          </div>
        </fieldset>
      </SettingsSection>
      <SupportToggle />
    </>
  );
}
