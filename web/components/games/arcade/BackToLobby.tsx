"use client";

// Nút "Quay lại Sảnh Gieo Hạt" ở góc trên bên trái mọi trang trò chơi con (#103), gắn qua app/tro-choi/layout.tsx.
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { GAMES_HREF } from "@/lib/market";

export function BackToLobby() {
  const pathname = usePathname();
  if (pathname === GAMES_HREF) return null;
  return (
    <Link href={GAMES_HREF} className="mb-3 inline-flex h-10 w-fit items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-[13px] font-semibold text-fg-2 transition-colors hover:border-pos hover:text-fg">
      <ArrowLeft className="size-4" aria-hidden />Quay lại Sảnh Gieo Hạt
    </Link>
  );
}
