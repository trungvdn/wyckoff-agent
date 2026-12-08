"use client";

import { Eye, EyeOff, Lock, Mail, User, type LucideIcon } from "lucide-react";
import { useId, useState, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { FIELD } from "./AuthShell";

const FIELD_ICONS = { user: User, mail: Mail, lock: Lock } satisfies Record<string, LucideIcon>;

/** Ô nhập có icon bên trái theo mẫu Paper2Pro. Nhãn chỉ dành cho trình đọc màn hình (chữ gợi ý nằm trong ô);
 *  `password`: thêm nút ẩn/hiện mật khẩu. Nút và `hint` nằm ngoài `<label>` để tên ô chỉ là `label`;
 *  `hint` nối vào ô bằng `aria-describedby`. */
export function AuthField({ label, icon, password = false, hint, ...input }: ComponentPropsWithoutRef<"input"> & {
  label: string;
  icon: keyof typeof FIELD_ICONS;
  password?: boolean;
  hint?: ReactNode;
}) {
  const [shown, setShown] = useState(false);
  const uid = useId();
  const id = input.id ?? `${uid}-input`;
  const hintId = `${uid}-hint`;
  const Icon = FIELD_ICONS[icon];
  return (
    <div className="flex flex-col gap-1.5 text-[13px] text-muted">
      <div className="relative">
        <label htmlFor={id} className="sr-only">{label}</label>
        <Icon aria-hidden="true" size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-faint" />
        <input
          {...input}
          id={id}
          aria-describedby={hint ? hintId : input["aria-describedby"]}
          type={password ? (shown ? "text" : "password") : input.type}
          className={`${FIELD} h-12 rounded-md pl-11 ${password ? "pr-12" : ""} ${input.className ?? ""}`}
        />
        {password && (
          <button
            type="button"
            onClick={() => setShown(!shown)}
            aria-label={shown ? "Ẩn mật khẩu đang nhập" : "Hiện mật khẩu đang nhập"}
            aria-pressed={shown}
            className="absolute top-1/2 right-1.5 grid size-9 -translate-y-1/2 cursor-pointer place-items-center rounded-md border-0 bg-transparent text-faint transition-colors hover:text-fg"
          >
            {shown ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        )}
      </div>
      {hint && <div id={hintId} className="flex flex-col gap-1.5">{hint}</div>}
    </div>
  );
}
