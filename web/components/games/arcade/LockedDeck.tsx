"use client";

// Sắp ra mắt (#103, Sảnh chơi): 3 trò chơi đang làm. Nút "Nhắc tôi" ghi vào danh sách chờ của server (`game_waitlist`); khi trò ra mắt,
// `scripts/game_waitlist.py launch` gửi một tin chuông. Bấm lần nữa để bỏ nhắc. Mã trò khớp SOON_GAMES ở wyckoff/arcade.py.
import { useState } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { remindSoonGame } from "@/lib/api";
import { ACTION, HEAD, HEADING } from "./styles";

const SOON = [
  { id: "composite-man", name: "Thám tử Composite Man", body: "Đánh dấu SC, AR, ST, Spring theo đúng thứ tự trước khi hết giờ." },
  { id: "doc-vi-dong-tien", name: "Đọc vị dòng tiền", body: "Giá bị che, chỉ thấy khối lượng: phiên tới cung hay cầu thắng?" },
  { id: "giu-vung-tay-cheo", name: "Giữ vững tay chèo", body: "Đặt cắt lỗ, chốt lãi trước khi tua nến, rồi xem quy tắc có đứng vững." },
];

export function LockedDeck({ reminders, failed, onChanged }: {
  /** null khi sảnh chưa tải: nút Nhắc tôi giữ chỗ */
  reminders: string[] | null;
  /** Sảnh tải lỗi: ẩn nút vì chưa biết trò nào đang bật nhắc */
  failed: boolean;
  onChanged: (reminders: string[]) => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const toggle = async (id: string, on: boolean) => {
    setBusy(id);
    setError(null);
    try {
      onChanged((await remindSoonGame(id, on)).reminders);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa lưu được, thử lại sau.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <section aria-labelledby="games-soon">
      <div className={HEAD}><h2 id="games-soon" className={HEADING}>Sắp ra mắt</h2></div>
      <ul className="m-0 list-none p-0">
        {SOON.map((g) => {
          const on = reminders?.includes(g.id) ?? false;
          return (
            <li key={g.id} className="flex items-center justify-between gap-5 border-line py-3.5 not-first:border-t">
              <div>
                <h3 className="m-0 text-base font-bold text-fg">{g.name}</h3>
                <p className="m-0 max-w-[52ch] text-sm text-fg-2">{g.body}</p>
              </div>
              {reminders == null ? !failed && <Skeleton className="h-11 w-29 shrink-0 rounded-lg" /> : (
                <button type="button" onClick={() => void toggle(g.id, !on)} disabled={busy !== null} aria-pressed={on} aria-label={`Nhắc tôi khi ${g.name} ra mắt`}
                  className={cx(ACTION, "w-29 px-0", on && "border-pos text-pos")}>{on ? "Sẽ nhắc bạn" : "Nhắc tôi"}</button>
              )}
            </li>
          );
        })}
      </ul>
      <p role="status" className="m-0 text-sm text-muted">
        {error ? <span className="text-neg">{error}</span> : "Bật Nhắc tôi thì chuông thông báo sẽ báo khi trò mở."}
      </p>
    </section>
  );
}
