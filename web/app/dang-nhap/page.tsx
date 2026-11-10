import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/LoginForm";
import { safeNext } from "@/lib/market";

export const metadata: Metadata = { title: "Đăng nhập" };

/** /dang-nhap: một tài khoản, đặt bằng scripts/set_password.py. Đã đăng nhập thì proxy.ts chuyển đi trước khi tới đây. */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams;
  return <LoginForm next={safeNext(typeof next === "string" ? next : null)} />;
}
