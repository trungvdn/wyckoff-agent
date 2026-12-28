import type { Metadata } from "next";
import { cookies } from "next/headers";
import { SettingsPanel } from "@/components/account/SettingsPanel";
import { parseChoice, THEME_COOKIE } from "@/lib/theme";

export const metadata: Metadata = { title: "Giao diện" };

/** /tai-khoan/cai-dat: tùy chọn cá nhân (#73), hiện có giao diện Tối, Sáng, Theo hệ thống. */
export default async function SettingsPage() {
  const initial = parseChoice((await cookies()).get(THEME_COOKIE)?.value);
  return <SettingsPanel initial={initial} />;
}
