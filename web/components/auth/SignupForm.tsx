"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { ApiError, signup } from "@/lib/api";
import { LEGAL_PAGES, LOGIN_HREF } from "@/lib/market";
import type { LegalDocSummary } from "@/lib/types";
import { AuthShell, FIELD, LABEL, LINK, MIN_PASSWORD, PasswordMeter } from "./AuthShell";
import { CheckEmail } from "./CheckEmail";

/** Đăng ký: mã mời (khi cần), email, mật khẩu, đồng ý ba văn bản bản hiện hành (#40). Xong thì chờ xác minh email. */
export function SignupForm({ needInvite, docs }: { needInvite: boolean; docs: LegalDocSummary[] }) {
  const [invite, setInvite] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const ready = agreed && password.length >= MIN_PASSWORD && email.trim() !== "" && (!needInvite || invite.trim() !== "");

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError("");
    try {
      await signup(email.trim(), password, invite.trim(), Object.fromEntries(docs.map((d) => [d.slug, d.version])));
      setPassword("");
      setSentTo(email.trim());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không đăng ký được. Thử lại sau.");
    } finally {
      setBusy(false);
    }
  }

  if (sentTo) return <CheckEmail email={sentTo} />;

  return (
    <AuthShell
      titleId="signup-title"
      title="Đăng ký"
      lead={needInvite ? "Wyckoff Agent đang dùng thử với nhóm nhỏ, cần mã mời để đăng ký." : undefined}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        {needInvite && (
          <label className={LABEL}>
            Mã mời
            <input
              name="invite"
              value={invite}
              onChange={(e) => setInvite(e.target.value.toUpperCase())}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={40}
              required
              autoFocus
              placeholder="WYK-XXXX-XXXX"
              className={`${FIELD} font-mono tracking-wider`}
            />
          </label>
        )}
        <label className={LABEL}>
          Email
          <input
            name="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={254}
            required
            autoFocus={!needInvite}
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
            autoComplete="new-password"
            maxLength={256}
            required
            placeholder={`Từ ${MIN_PASSWORD} ký tự`}
            className={FIELD}
          />
          <PasswordMeter length={password.length} min={MIN_PASSWORD} />
        </label>
        <label className="flex cursor-pointer items-start gap-3 leading-relaxed text-fg-2">
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-1 size-4 flex-none accent-pos" />
          <span>
            Tôi đồng ý với{" "}
            {LEGAL_PAGES.map((p, i) => (
              <span key={p.slug}>
                <Link href={p.href} target="_blank" className={LINK}>{p.label}</Link>
                {i < LEGAL_PAGES.length - 2 ? ", " : i === LEGAL_PAGES.length - 2 ? " và " : "."}
              </span>
            ))}
          </span>
        </label>
        {error && <p role="alert" className="m-0 text-sm text-neg">{error}</p>}
        <Button type="submit" disabled={!ready || busy} className="w-full">{busy ? "Đang tạo tài khoản…" : "Tạo tài khoản"}</Button>
      </form>
      <p className="m-0 text-[13px] text-muted">Đã có tài khoản? <Link href={LOGIN_HREF} className={LINK}>Đăng nhập</Link></p>
    </AuthShell>
  );
}
