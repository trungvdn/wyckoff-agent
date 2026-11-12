"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ApiError, acceptConsent } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { LEGAL_PAGES } from "@/lib/market";
import type { ConsentStatus } from "@/lib/types";

/** Đồng ý các văn bản bản hiện hành; văn bản mở ở thẻ mới để không mất trang này. */
export function ConsentForm({ status, next }: { status: ConsentStatus; next: string }) {
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const updated = status.history.length > 0;
  const pending = new Set(status.pending.map((d) => d.slug));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!checked || busy) return;
    setBusy(true);
    setError("");
    try {
      await acceptConsent(Object.fromEntries(status.docs.map((d) => [d.slug, d.version])));
      window.location.assign(next);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không lưu được. Thử lại sau.");
      setBusy(false);
    }
  }

  return (
    <main className="flex flex-1 flex-col items-center justify-center py-10 sm:py-16">
      <Card labelledBy="consent-title" className="w-full max-w-[520px] gap-5 sm:p-7">
        <h1 id="consent-title" className="m-0 text-xl font-semibold">
          {updated ? "Điều khoản đã được cập nhật" : "Trước khi bắt đầu"}
        </h1>
        <p className="m-0 leading-relaxed text-fg-2">
          {updated
            ? "Một số văn bản có phiên bản mới. Đọc và đồng ý để tiếp tục dùng Wyckoff Agent."
            : "Wyckoff Agent là công cụ phân tích kỹ thuật, không phải lời khuyên đầu tư. Đọc các văn bản dưới đây và đồng ý để tiếp tục."}
        </p>
        <ul className="m-0 grid list-none gap-2 p-0">
          {status.docs.map((d) => {
            const page = LEGAL_PAGES.find((p) => p.slug === d.slug);
            return (
              <li key={d.slug} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-sunken px-3.5 py-2.5">
                <Link href={page?.href ?? "/"} target="_blank" className="font-semibold text-pos hover:text-pos-hover">{d.title} ↗</Link>
                <span className="text-xs text-muted">
                  {pending.has(d.slug) && updated && <span className="mr-2 font-semibold text-event">Mới</span>}
                  Phiên bản {d.version} · {fmtDate(d.updated)}
                </span>
              </li>
            );
          })}
        </ul>
        <p className="m-0 text-[13px] text-event">Các văn bản hiện là bản nháp, chưa qua thẩm định pháp lý.</p>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <label className="flex cursor-pointer items-start gap-3 leading-relaxed">
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
              className="mt-1 size-4 flex-none accent-pos"
            />
            <span>Tôi đã đọc và đồng ý với Điều khoản sử dụng, Chính sách quyền riêng tư và Miễn trừ trách nhiệm.</span>
          </label>
          {error && <p role="alert" className="m-0 text-neg">{error}</p>}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <LogoutButton />
            <Button type="submit" disabled={!checked || busy}>{busy ? "Đang lưu…" : "Đồng ý và tiếp tục"}</Button>
          </div>
        </form>
      </Card>
    </main>
  );
}
