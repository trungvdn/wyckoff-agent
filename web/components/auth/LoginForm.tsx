"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ApiError, login } from "@/lib/api";

const FIELD = "h-11 w-full rounded-lg border border-line-strong bg-sunken px-3 text-[15px] text-fg outline-none transition-colors focus:border-pos";
const LABEL = "flex flex-col gap-1.5 text-[13px] text-muted";

/** Form đăng nhập. Thành công thì tải lại toàn trang tới `next` để các trang server đọc cookie mới. */
export function LoginForm({ next }: { next: string }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await login(username.trim(), password);
      window.location.assign(next);
    } catch (err) {
      setPassword("");
      setError(err instanceof ApiError ? err.message : "Không đăng nhập được. Thử lại sau.");
      setBusy(false);
    }
  }

  return (
    <main className="flex flex-1 flex-col items-center justify-center py-10 sm:py-20">
      <Card labelledBy="login-title" className="w-full max-w-[400px] gap-5 sm:p-7">
        <div className="flex items-center gap-2.5 text-pos">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="3 17 9 11 13 15 21 7" />
            <polyline points="15 7 21 7 21 13" />
          </svg>
          <span className="text-[19px] font-bold tracking-tight text-fg">Wyckoff Agent</span>
        </div>
        <h1 id="login-title" className="m-0 text-xl font-semibold text-fg">Đăng nhập</h1>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <label className={LABEL}>
            Tên đăng nhập
            <input
              name="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={64}
              required
              autoFocus
              className={FIELD}
            />
          </label>
          <label className={LABEL}>
            Mật khẩu
            <input
              name="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              maxLength={256}
              required
              className={FIELD}
            />
          </label>
          {error && <p role="alert" className="m-0 text-sm text-neg">{error}</p>}
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? "Đang đăng nhập…" : "Đăng nhập"}
          </Button>
        </form>
      </Card>
    </main>
  );
}
