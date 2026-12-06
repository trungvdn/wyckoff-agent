import { BackToLobby } from "@/components/games/arcade/BackToLobby";

/** Mọi trang dưới /tro-choi: trang trò chơi con có nút quay lại Sảnh Gieo Hạt ở góc trên bên trái (#103). */
export default function GamesLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col">
      <BackToLobby />
      {children}
    </div>
  );
}
