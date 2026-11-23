import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/LoginForm";
import { getSession } from "@/lib/api";
import { safeNext } from "@/lib/market";

export const metadata: Metadata = { title: "Đăng nhập" };

/** /dang-nhap: đăng nhập bằng email (hoặc tên admin trong .env). Đã đăng nhập thì proxy.ts chuyển đi trước khi tới đây. */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams;
  const session = await getSession().catch(() => null);
  return (
    <LoginForm
      next={safeNext(typeof next === "string" ? next : null)}
      signupOpen={session?.signup !== "off"}
      trialOpen={Boolean(session?.trial_enabled)}
    />
  );
}
