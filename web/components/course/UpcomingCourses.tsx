"use client";

// Khóa đang biên soạn ở /khoa-hoc: thẻ xem trước chủ đề và công tắc "Nhận thông báo khi mở lớp". Lựa chọn lưu theo tài
// khoản (PUT /api/account/course-waitlist, mã khóa cùng `UPCOMING_COURSES` ở wyckoff/user_settings.py).
import { Bell, BellRing } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { cx } from "@/components/ui/Card";
import { ApiError, getCourseWaitlist, setCourseWaitlist } from "@/lib/api";
import { CourseCover, type CoverKind } from "./CourseCovers";
import { ghostBtn } from "./parts";

const UPCOMING: { id: CoverKind; title: string; topics: string[] }[] = [
  {
    id: "ky-thuat",
    title: "Phân tích kỹ thuật",
    topics: ["Xu hướng, hỗ trợ và kháng cự", "Mô hình giá và đường trung bình", "RSI, MACD đi cùng khối lượng"],
  },
  {
    id: "rui-ro",
    title: "Quản trị rủi ro & Tâm lý giao dịch",
    topics: ["Đi vốn và tính khối lượng lệnh", "Đặt điểm cắt lỗ", "Kiểm soát FOMO và hoảng loạn"],
  },
  {
    id: "dong-tien",
    title: "Dòng tiền lớn & Vĩ mô Việt Nam",
    topics: ["Hành vi khối ngoại, tự doanh", "Sóng ngành", "Lãi suất, tỷ giá, chính sách tiền tệ"],
  },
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
    <section aria-labelledby="sap-ra-mat" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 id="sap-ra-mat" className="m-0 text-lg font-semibold text-fg">Sắp ra mắt</h2>
        <p className="m-0 text-sm text-muted">Đang biên soạn. Chủ đề dưới đây là dự kiến và có thể thay đổi.</p>
      </div>
      <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-3">
        {UPCOMING.map((c) => {
          const on = chosen?.includes(c.id) ?? false;
          return (
            <li key={c.id} className="relative flex min-w-0 flex-col gap-3 overflow-hidden rounded-xl border border-dashed border-line-strong bg-surface/60 p-4 backdrop-blur-sm">
              <div aria-hidden="true" className="pointer-events-none absolute -top-2 -right-6 w-40 opacity-25 grayscale">
                <CourseCover kind={c.id} />
              </div>
              <span className="w-fit rounded-md border border-soon/40 bg-surface px-2 py-0.5 text-xs font-semibold text-fg">Sắp ra mắt</span>
              <h3 className="relative m-0 min-h-11 text-base leading-snug font-semibold text-fg">{c.title}</h3>
              <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[13px] text-fg-2">
                {c.topics.map((t) => (
                  <li key={t} className="flex gap-2">
                    <span aria-hidden="true" className="mt-[7px] size-1.5 flex-none rounded-full bg-line-strong" />
                    {t}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                aria-pressed={on}
                aria-label={`Nhận thông báo khi mở lớp ${c.title}`}
                disabled={chosen === null || busy === c.id}
                onClick={() => toggle(c.id, !on)}
                className={cx(ghostBtn, "mt-auto disabled:cursor-default disabled:opacity-60", on && "border-pos/60 bg-pos/10 text-pos-hover")}
              >
                {on ? <BellRing size={16} aria-hidden="true" /> : <Bell size={16} aria-hidden="true" />}
                {on ? "Đã bật thông báo" : "Nhận thông báo khi mở lớp"}
              </button>
            </li>
          );
        })}
      </ul>
      {failed && (
        <p role="alert" className="m-0 flex flex-wrap items-center gap-2 text-sm text-neg">
          Không tải được đăng ký nhận thông báo.
          <button type="button" onClick={() => load()} className={ghostBtn}>Thử lại</button>
        </p>
      )}
      {error && <p role="alert" className="m-0 text-sm text-neg">{error}</p>}
    </section>
  );
}
