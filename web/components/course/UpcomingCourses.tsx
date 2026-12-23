"use client";

// Khóa đang biên soạn ở /khoa-hoc: chủ đề dự kiến và công tắc "Nhận thông báo khi mở lớp". Lựa chọn lưu theo tài
// khoản (PUT /api/account/course-waitlist, mã khóa cùng `UPCOMING_COURSES` ở wyckoff/user_settings.py).
import { Bell, BellRing } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { cx } from "@/components/ui/Card";
import { ApiError, getCourseWaitlist, setCourseWaitlist } from "@/lib/api";
import { ghostBtn } from "./parts";

const UPCOMING: { id: string; title: string; topics: string }[] = [
  { id: "ky-thuat", title: "Phân tích kỹ thuật", topics: "Xu hướng, hỗ trợ và kháng cự, mô hình giá, RSI và MACD" },
  { id: "rui-ro", title: "Quản trị rủi ro & Tâm lý giao dịch", topics: "Khối lượng lệnh, điểm cắt lỗ, kiểm soát FOMO" },
  { id: "dong-tien", title: "Dòng tiền lớn & Vĩ mô Việt Nam", topics: "Khối ngoại, tự doanh, lãi suất, tỷ giá" },
];

export function UpcomingCourses() {
  // null: đang tải danh sách đã đăng ký
  const [chosen, setChosen] = useState<string[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback((signal?: AbortSignal) => {
    getCourseWaitlist(signal)
      .then((r) => {
        setChosen(r.courses);
        setFailed(false);
      })
      .catch(() => {
        if (!signal?.aborted) setFailed(true);
      });
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    load(ctrl.signal);
    return () => ctrl.abort();
  }, [load]);

  async function toggle(id: string, on: boolean) {
    setBusy(id);
    setError(null);
    try {
      setChosen((await setCourseWaitlist(id, on)).courses);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Không lưu được, thử lại sau.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section aria-labelledby="dang-bien-soan" className="min-w-0">
      <h2 id="dang-bien-soan" className="m-0 text-xl font-semibold tracking-tight text-fg sm:text-2xl">Đang biên soạn</h2>
      <ul className="m-0 mt-3 list-none p-0">
        {UPCOMING.map((c) => {
          const on = chosen?.includes(c.id) ?? false;
          return (
            <li key={c.id} className="flex min-h-20 items-center justify-between gap-4 border-line py-3.5 not-first:border-t">
              <div className="min-w-0">
                <h3 className="m-0 text-[15px] leading-snug font-semibold text-fg">{c.title}</h3>
                <p className="m-0 text-sm text-muted">{c.topics}</p>
              </div>
              <button
                type="button"
                aria-pressed={on}
                aria-label={`Nhận thông báo khi mở lớp ${c.title}`}
                disabled={chosen === null || busy === c.id}
                onClick={() => toggle(c.id, !on)}
                className={cx(ghostBtn, "w-28 flex-none px-3 disabled:cursor-default disabled:opacity-60", on && "border-pos/60 bg-pos/10 text-pos-hover")}
              >
                {on ? <BellRing size={16} aria-hidden="true" /> : <Bell size={16} aria-hidden="true" />}
                {on ? "Sẽ báo" : "Báo tôi"}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="m-0 mt-1 text-[13px] text-muted">Chủ đề là dự kiến và có thể thay đổi. Bấm “Báo tôi” để nhận thông báo khi mở lớp.</p>
      {failed && (
        <p role="alert" className="m-0 mt-2 flex flex-wrap items-center gap-2 text-sm text-neg">
          Không tải được đăng ký nhận thông báo.
          <button type="button" onClick={() => load()} className={ghostBtn}>Thử lại</button>
        </p>
      )}
      {error && <p role="alert" className="m-0 mt-2 text-sm text-neg">{error}</p>}
    </section>
  );
}
