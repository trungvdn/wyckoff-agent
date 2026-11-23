"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";
import { ApiError, startTrial } from "@/lib/api";
import { fmtMillionWords } from "@/lib/format";
import { LOGIN_HREF, PAPER_HREF, SIGNUP_HREF } from "@/lib/market";

const NAME_MAX = 24; // khớp NAME_MAX trong wyckoff/trial.py

const ICON = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

function Feature({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3 rounded-xl border border-line bg-surface/70 p-3.5 backdrop-blur-sm">
      <span className="grid size-9 flex-none place-items-center rounded-lg bg-pos-soft text-pos">{icon}</span>
      <span className="flex flex-col gap-0.5">
        <b className="text-sm font-semibold text-fg">{title}</b>
        <span className="text-[13px] leading-snug text-muted">{children}</span>
      </span>
    </li>
  );
}

/** Trang Bắt đầu chơi thử (#88): nhập tên khách rồi vào thẳng Đầu tư giả lập, không email, không mật khẩu.
 *  `capital`: vốn ảo (đồng) theo config/paper.yaml. */
export function TrialStart({ capital, signupOpen }: { capital: number | null; signupOpen: boolean }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ready = name.trim() !== "";

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError("");
    try {
      await startTrial(name.trim());
      window.location.assign(PAPER_HREF);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        window.location.assign(PAPER_HREF); // đã đăng nhập ở tab khác
        return;
      }
      setError(err instanceof ApiError ? err.message : "Chưa bắt đầu được. Thử lại sau.");
      setBusy(false);
    }
  }

  return (
    <main className="relative isolate flex flex-1 flex-col gap-8 overflow-hidden rounded-3xl border border-line bg-sunken px-5 py-6 sm:px-10 sm:py-8">
      {/* Quầng màu nền, chỉ trang trí */}
      <div aria-hidden="true" className="pointer-events-none absolute -top-32 -right-24 -z-10 size-[460px] rounded-full bg-pos/20 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-40 -left-24 -z-10 size-[420px] rounded-full bg-event/15 blur-3xl" />

      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2.5 text-pos">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="3 17 9 11 13 15 21 7" />
            <polyline points="15 7 21 7 21 13" />
          </svg>
          <span className="text-[19px] font-bold tracking-tight text-fg">Wyckoff Agent</span>
        </span>
        <span className="text-[13px] text-muted">
          <span className="max-sm:hidden">Đã có tài khoản? </span>
          <Link href={LOGIN_HREF} className="font-semibold text-pos underline-offset-2 hover:text-pos-hover hover:underline">Đăng nhập</Link>
        </span>
      </div>

      <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-12">
        <section aria-labelledby="trial-title" className="flex flex-col gap-6">
          <span className="w-fit rounded-full border border-event-dim bg-event-soft px-3 py-1 text-[13px] font-semibold text-event">
            Miễn phí · Không cần email
          </span>
          <h1 id="trial-title" className="m-0 text-[32px] leading-[1.15] font-bold tracking-tight text-fg sm:text-[44px]">
            Tập đầu tư chứng khoán với{" "}
            <span className="bg-gradient-to-r from-pos to-event bg-clip-text text-transparent">{fmtMillionWords(capital)} tiền ảo</span>
          </h1>
          <p className="m-0 max-w-[520px] text-base leading-relaxed text-fg-2 sm:text-[17px]">
            Đặt lệnh mua bán cổ phiếu HOSE, HNX, UPCoM, khớp theo giá giao dịch thật, có phí, thuế và T+2 như tài khoản thật.
            Sai thì làm lại, không mất đồng nào.
          </p>

          <form onSubmit={submit} className="flex max-w-[520px] flex-col gap-3 rounded-2xl border border-line-strong bg-surface p-4 shadow-xl sm:p-5">
            <label htmlFor="trial-name" className="text-sm font-semibold text-fg">Bạn tên là gì?</label>
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                id="trial-name"
                name="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={NAME_MAX}
                autoComplete="given-name"
                placeholder="Ví dụ: Minh"
                required
                autoFocus
                className="h-12 w-full min-w-0 rounded-xl sm:flex-1 border border-line-strong bg-sunken px-4 text-base text-fg outline-none transition-colors focus:border-pos"
              />
              <button
                type="submit"
                disabled={!ready || busy}
                className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-pos px-7 text-base font-bold text-on-pos shadow-lg transition hover:enabled:-translate-y-0.5 hover:enabled:bg-pos-hover disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy ? "Đang mở…" : "Bắt đầu"}
                {!busy && <svg {...ICON}><line x1="5" y1="12" x2="19" y2="12" /><polyline points="13 6 19 12 13 18" /></svg>}
              </button>
            </div>
            {error && <p role="alert" className="m-0 text-sm text-neg">{error}</p>}
            <p className="m-0 text-[13px] leading-relaxed text-muted">
              Chơi thử tới 23:59 hôm nay.{" "}
              {signupOpen ? (
                <>Muốn giữ danh mục qua ngày mai thì <Link href={SIGNUP_HREF} className="text-pos underline-offset-2 hover:underline">đăng ký miễn phí</Link> bất cứ lúc nào.</>
              ) : (
                "Muốn giữ danh mục qua ngày mai thì đăng ký tài khoản."
              )}
            </p>
          </form>
        </section>

        {/* Màn hẹp: hình lên trên, nhỏ lại để form vẫn ở gần đầu trang */}
        <div className="relative mx-auto w-full max-w-[340px] max-lg:order-first lg:max-w-[560px]">
          <Image
            src="/illustrations/bat-dau.svg"
            alt="Chú heo đất cạnh các cây nến tăng, tên lửa và đồng xu bay"
            width={520}
            height={440}
            priority
            unoptimized
            className="h-auto w-full drop-shadow-2xl"
          />
        </div>
      </div>

      <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-3">
        <Feature title="Giá thật ba sàn" icon={<svg {...ICON}><line x1="4" y1="20" x2="20" y2="20" /><polyline points="4 15 9 10 13 13 20 6" /></svg>}>
          Lệnh khớp theo nến phút thật sau phiên, giới hạn theo thanh khoản.
        </Feature>
        <Feature title="Như tài khoản thật" icon={<svg {...ICON}><rect x="3" y="5" width="18" height="14" rx="2" /><line x1="3" y1="10" x2="21" y2="10" /></svg>}>
          Lô 100, bước giá, trần sàn, phí, thuế bán và T+2.
        </Feature>
        <Feature title="Quy tắc bán của bạn" icon={<svg {...ICON}><polyline points="20 6 9 17 4 12" /></svg>}>
          Đặt mức Chốt lãi, Chốt lỗ và xem quy tắc đạt hay chưa.
        </Feature>
      </ul>

      <p className="m-0 text-center text-[13px] text-faint">Tiền ảo để luyện tập, không phải lời khuyên đầu tư.</p>
    </main>
  );
}
