"use client";

// Trạng thái xem Đường đua: vị trí đang xem (số phiên, có phần lẻ khi đang chạy), phát lại, người đang so găng.
import { useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useState } from "react";

/** Thời gian chạy qua một phiên khi phát lại */
const MS_PER_SESSION = 620;

export interface RaceState {
  /** Vị trí trên trục phiên, 0 là vạch xuất phát */
  pos: number;
  /** Phiên gần nhất với vị trí đang xem */
  session: number;
  playing: boolean;
  seek: (pos: number) => void;
  toggle: () => void;
  rival: number | null;
  pick: (runner: number | null) => void;
}

/** `first`: phiên đầu của thanh phiên; trang Giải tháng bắt đầu từ phiên 1, nơi khác từ vạch xuất phát */
export function useRace(race: { last: number; runners: { you: boolean }[] }, first = 0): RaceState {
  const { last } = race;
  const [at, setAt] = useState(last);
  const [playing, setPlaying] = useState(false);
  const [rival, setRival] = useState<number | null>(null);
  const reduced = useReducedMotion();
  // Dữ liệu trang được làm mới (thêm phiên, bảng đổi) thì vị trí cũ vẫn phải nằm trong khoảng có số
  const pos = Math.max(first, Math.min(at, last));

  const done = pos >= last;
  const running = playing && !done;

  // Tới đích thì `running` tắt nên vòng khung hình dừng
  useEffect(() => {
    if (!running) return;
    let id = 0, prev = performance.now();
    const step = (now: number) => {
      const d = (now - prev) / MS_PER_SESSION;
      prev = now;
      setAt((x) => Math.min(last, x + d));
      id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [running, last]);

  const seek = useCallback((x: number) => { setPlaying(false); setAt(x); }, []);
  const toggle = () => {
    if (running) return setPlaying(false);
    // Giảm chuyển động: mỗi lần bấm sang một phiên, không chạy
    if (reduced) { setPlaying(false); return setAt(done ? first : Math.floor(pos) + 1); }
    if (done) setAt(first);
    setPlaying(true);
  };
  const pick = useCallback((r: number | null) => setRival((x) => (r === x ? null : r)), []);
  const valid = rival != null && rival < race.runners.length && !race.runners[rival].you ? rival : null;
  return { pos, session: Math.round(pos), playing: running, seek, toggle, rival: valid, pick };
}
