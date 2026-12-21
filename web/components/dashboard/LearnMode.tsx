"use client";

// Chế độ Giải thích của Wyckoff Workspace: bật thì cột Chẩn đoán, Nhật ký sự kiện hiện thêm lời giải thích thuật ngữ
// (pha A–E, 3 quy luật, sự kiện). Lựa chọn nhớ ở localStorage của trình duyệt (tiện ích cá nhân, không cần lưu server).
import { BookOpen } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";

const KEY = "wyckoff_learn_mode";

interface LearnValue {
  on: boolean;
  toggle: () => void;
}

const Ctx = createContext<LearnValue>({ on: true, toggle: () => {} });

export function LearnModeProvider({ children }: { children: ReactNode }) {
  // Mặc định bật, như thiết kế; đọc lựa chọn cũ sau khi gắn để HTML của server và client giống nhau
  const [on, setOn] = useState(true);
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- đọc lựa chọn đã lưu một lần sau khi gắn
      if (window.localStorage.getItem(KEY) === "0") setOn(false);
    } catch {
      // trình duyệt chặn bộ nhớ: giữ mặc định
    }
  }, []);
  const toggle = useCallback(() => {
    setOn((v) => {
      try {
        window.localStorage.setItem(KEY, v ? "0" : "1");
      } catch {
        // bỏ qua
      }
      return !v;
    });
  }, []);
  const value = useMemo(() => ({ on, toggle }), [on, toggle]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLearnMode(): LearnValue {
  return useContext(Ctx);
}

/** `terminal`: bản gọn ở thanh mã (cao 32px ở màn rộng; chữ "Giải thích" chỉ hiện từ 1500px, tên đủ ở aria-label).
 *  `menu`: một dòng trong menu Thêm của thanh mã ở điện thoại. */
export function LearnSwitch({ terminal = false, menu = false }: { terminal?: boolean; menu?: boolean }) {
  const { on, toggle } = useLearnMode();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label="Chế độ Giải thích"
      onClick={toggle}
      title="Hiện lời giải thích thuật ngữ Wyckoff ở cột Chẩn đoán và Nhật ký sự kiện"
      className={cx(
        "inline-flex flex-none cursor-pointer items-center gap-2 rounded-lg text-[13px] font-medium whitespace-nowrap text-fg-2 transition-colors",
        menu ? "h-11 w-full justify-between px-2.5 hover:bg-surface"
          : terminal ? "h-10 border border-line px-2.5 hover:border-line-strong wide:h-8 wide:gap-1.5 wide:px-2 wide:text-xs"
          : "h-10 border border-line px-3 hover:border-line-strong wide:h-8",
      )}
    >
      <BookOpen aria-hidden="true" className="size-3.5 text-event" strokeWidth={2} />
      <span className={cx(terminal && "hidden min-[1500px]:inline", menu && "mr-auto")}>{terminal ? "Giải thích" : "Chế độ Giải thích"}</span>
      <span aria-hidden="true" className={cx("relative h-4.5 w-8 flex-none rounded-full transition-colors", on ? "bg-event" : "bg-line-strong")}>
        <span className={cx("absolute top-0.5 size-3.5 rounded-full bg-fg transition-[left]", on ? "left-4" : "left-0.5")} />
      </span>
    </button>
  );
}
