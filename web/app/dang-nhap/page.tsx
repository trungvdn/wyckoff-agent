import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/LoginForm";
import { getSession } from "@/lib/api";
import { safeNext } from "@/lib/market";

export const metadata: Metadata = { title: "Đăng nhập" };

type Params = { next?: string | string[]; google?: string | string[]; facebook?: string | string[]; buoc?: string | string[] };
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : null);

/** /dang-nhap: đăng nhập bằng email (hoặc tên admin trong .env) hoặc Google (#34). Đã đăng nhập thì proxy.ts chuyển đi
 *  trước khi tới đây. FastAPI chuyển về đây sau Google: `?google=<mã lỗi>`, hoặc `?buoc=ma` khi tài khoản cần mã hai lớp. */
export default async function LoginPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const session = await getSession().catch(() => null);
  return (
    <LoginForm
      next={safeNext(one(params.next))}
      signupOpen={session?.signup !== "off"}
      trialOpen={Boolean(session?.trial_enabled)}
      google={Boolean(session?.google)}
      googleError={one(params.google)}
      facebook={Boolean(session?.facebook)}
      facebookError={one(params.facebook)}
      codeStep={one(params.buoc) === "ma"}
    />
  );
}
