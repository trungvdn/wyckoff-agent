"use client";

// Cài đặt cá nhân (#73): giao diện Tối, Sáng, Theo hệ thống. Chọn là áp ngay trên trang rồi lưu theo tài khoản;
// API chép lựa chọn vào cookie để lần tải sau layout gốc đặt đúng bộ màu trước khi vẽ. Chỗ cho tùy chọn cá nhân về sau.
// Trợ lý ảo góc màn hình (nút Paper2Pro Lắng Nghe) lưu ở máy này (localStorage, lib/support.ts), không theo tài khoản.
// Bố cục menu bỏ từ 10/12/2026: menu luôn là hàng ngang trên cùng.
// Chống giật: chọn là áp ngay, không khóa nút trong lúc lưu; bấm liên tục thì chỉ lần cuối được giữ; dòng trạng thái giữ chỗ cố định.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Card, cx } from "@/components/ui/Card";
import { Toggle } from "@/components/ui/Toggle";
import { ApiError, getUserSettings, updateUserSettings } from "@/lib/api";
import { getSupportHidden, setSupportHidden, subscribeSupport } from "@/lib/support";
import { applyChoice, THEME_CHOICES, type ThemeChoice } from "@/lib/theme";

const ICON = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

const ICONS: Record<ThemeChoice, React.ReactNode> = {
  dark: <svg {...ICON}><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" /></svg>,
  light: (
    <svg {...ICON}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  ),
  system: <svg {...ICON}><rect x="3" y="4" width="18" height="12" rx="2" /><line x1="8" y1="20" x2="16" y2="20" /><line x1="12" y1="16" x2="12" y2="20" /></svg>,
};

/** Trợ lý ảo góc màn hình (nút Paper2Pro Lắng Nghe: góp ý, hỏi đáp): ẩn hay hiện, lưu trên máy này như bố cục menu. */
function SupportToggle() {
  const hidden = useSyncExternalStore(subscribeSupport, getSupportHidden, () => false);
  return (
    <Card labelledBy="cd-ho-tro">
      <h2 id="cd-ho-tro" className="m-0 text-base font-semibold">Hỗ trợ</h2>
      <Toggle
        label="Hiển thị trợ lý ảo góc màn hình"
        note="Nút góc dưới bên phải để gửi câu hỏi, góp ý hoặc báo lỗi"
        checked={!hidden}
        onChange={(on) => setSupportHidden(!on)}
      />
      <p className="m-0 text-xs text-muted">Lưu trên máy này. Ẩn xong vẫn có thể bật lại tại đây.</p>
    </Card>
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
    <div className="flex flex-col gap-4 text-sm">
      <p className="m-0 text-muted">Tùy chọn cá nhân, lưu theo tài khoản nên áp dụng trên mọi thiết bị bạn đăng nhập.</p>
      <Card labelledBy="cd-giao-dien">
        <h2 id="cd-giao-dien" className="m-0 text-base font-semibold">Giao diện</h2>
        <fieldset className="m-0 border-0 p-0" aria-describedby="cd-giao-dien-note">
          <legend className="sr-only">Chọn giao diện</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {THEME_CHOICES.map((c) => (
              <label
                key={c.id}
                className={cx(
                  "flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border px-3 py-3 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-pos",
                  theme === c.id ? "border-pos bg-pos-soft" : "border-line-strong hover:border-muted",
                )}
              >
                <input
                  type="radio"
                  name="theme"
                  value={c.id}
                  checked={theme === c.id}
                  onChange={() => void choose(c.id)}
                  className="sr-only"
                />
                <span className={cx("mt-0.5 flex-none", theme === c.id ? "text-pos-hover" : "text-muted")}>{ICONS[c.id]}</span>
                <span className="flex flex-col">
                  <span className={cx("font-semibold", theme === c.id ? "text-pos-hover" : "text-fg")}>{c.label}</span>
                  <span className="text-xs text-muted">{c.note}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <p id="cd-giao-dien-note" className="m-0 text-xs text-muted">Biểu đồ và slide bài học đổi màu theo. Khi in trang luôn dùng nền sáng.</p>
        {/* Một dòng giữ chỗ cố định cho trạng thái lưu và lỗi: lưu xong hay lỗi không đẩy thẻ bên dưới */}
        <p role={error ? "alert" : "status"} className={cx("m-0 min-h-5 text-xs", error ? "text-neg" : "text-muted")}>
          {error ?? (busy ? "Đang lưu…" : "")}
        </p>
      </Card>
      <SupportToggle />
    </div>
  );
}
