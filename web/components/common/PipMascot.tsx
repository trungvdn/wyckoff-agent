import { useId } from "react";
import { cx } from "@/components/ui/Card";

/** Robot Pip mang logo Paper2Pro, linh vật của nút Hỗ trợ và góp ý (SupportWidget). Nét vẽ chép nguyên từ mockup đã duyệt
 *  28/12/2026 (Pip-Paper2Pro.svg), không sửa tay; màu và chuyển động (lơ lửng, chớp mắt, nghiêng đầu, vẫy tay, cười khi rê
 *  chuột) ở `.pip` trong globals.css. SVG inline nền trong suốt, cỡ đặt bằng `className`. `happy` giữ nét cười và vẫy tay
 *  (hộp đang mở, lời cảm ơn). Hình trang trí nên ẩn với trình đọc màn hình. */
export function PipMascot({ happy = false, className }: { happy?: boolean; className?: string }) {
  const id = useId();   // hộp góp ý và nút cùng hiện Pip: id của gradient phải riêng từng hình
  return (
    <svg viewBox="0 0 240 240" aria-hidden="true" className={cx("pip", happy && "pip-hi", className)}>
      <defs>
      <radialGradient id={`${id}-shell`} cx=".35" cy=".19" r=".86"><stop stopColor="var(--pip-1)"/><stop offset=".5" stopColor="var(--pip-2)"/><stop offset=".79" stopColor="var(--pip-3)"/><stop offset=".95" stopColor="var(--pip-4)"/><stop offset="1" stopColor="var(--pip-5)"/></radialGradient>
      <linearGradient id={`${id}-blue`} x2=".25" y2="1"><stop stopColor="var(--pip-6)"/><stop offset=".34" stopColor="var(--pip-7)"/><stop offset=".8" stopColor="var(--pip-8)"/><stop offset="1" stopColor="var(--pip-9)"/></linearGradient>
      <linearGradient id={`${id}-face`} x2=".2" y2="1"><stop stopColor="var(--pip-10)"/><stop offset=".45" stopColor="var(--pip-11)"/><stop offset="1" stopColor="var(--pip-12)"/></linearGradient>
      <linearGradient id={`${id}-mint`} x2="0" y2="1"><stop stopColor="var(--pip-13)"/><stop offset=".5" stopColor="var(--pip-14)"/><stop offset="1" stopColor="var(--pip-15)"/></linearGradient>
      </defs>
      <g className="pip-shade"><ellipse cx="120" cy="222" rx="46" ry="5" fill="var(--pip-16)" opacity=".38"/></g>
      <g className="pip-float" stroke="var(--pip-17)" strokeLinejoin="round" strokeWidth="3">
      <g transform="translate(240 0) scale(-1 1)"><g id={`${id}-hand`}><path d="M153 158Q157 141 172 150L182 162L164 176Z" fill={`url(#${id}-blue)`}/><path d="M166 157Q177 149 188 163C202 182 195 194 184 192Q165 187 162 169Q161 162 166 157" fill={`url(#${id}-shell)`}/><path d="M171 161Q178 158 185 167" stroke="var(--pip-1)" fill="none" strokeLinecap="round" strokeWidth="4"/></g></g>
      <path d="M94 185Q97 210 119 210T146 185" fill={`url(#${id}-blue)`}/>
      <path d="M90 135Q70 155 82 185Q90 202 120 202T158 185Q170 155 150 135Z" fill={`url(#${id}-shell)`}/>
      <path d="M86 142Q120 165 154 142" stroke="var(--pip-18)" strokeWidth="9" fill="none"/>
      <g stroke="none">
      <circle cx="120" cy="174.5" r="23" fill="var(--pip-19)" stroke="var(--pip-20)" strokeWidth="2"/>
      <g transform="translate(102.225 156.5) scale(.09)">
      <path fill="var(--pip-21)" d="M0 140H144L206 0L269 138L232 178L206 99L181 178H92L155 226L130 303L300 178H250L285 140H395L339 241L322 212L63 389L108 251Z"/>
      <path fill="var(--pip-22)" d="M206 0L269 138L232 178L206 99Z"/>
      <path fill="var(--pip-23)" d="M0 140L92 178L155 226L108 251Z"/>
      <path fill="var(--pip-24)" d="M108 251L155 226L130 303L63 389Z"/>
      <path fill="var(--pip-25)" d="M63 389L130 303L300 178L395 140L339 241L322 212Z"/>
      <path fill="var(--pip-23)" d="M199 318L276 261L311 389Z"/>
      <path fill="var(--pip-26)" d="M239 289L276 261L311 389Z"/>
      </g></g>
      <g className="pip-head">
      <path d="M121 47L141 24" stroke="var(--pip-27)" strokeWidth="9"/><path d="M121 46L141 24" stroke="var(--pip-28)" strokeWidth="4"/>
      <circle cx="143" cy="23" r="10" fill={`url(#${id}-mint)`}/><circle cx="140" cy="20" r="3" fill="var(--pip-1)" stroke="none"/>
      <rect x="25" y="75" width="190" height="52" rx="20" fill={`url(#${id}-blue)`}/>
      <path d="M35 92V108M205 92V108" stroke="var(--pip-29)" strokeWidth="5" strokeLinecap="round"/>
      <path d="M41 100C41 52 60 38 119 38S199 52 199 100Q199 148 120 148T41 100Z" fill={`url(#${id}-shell)`}/>
      <path d="M59 65Q69 48 110 47" stroke="var(--pip-1)" strokeWidth="6" fill="none" strokeLinecap="round"/>
      <path d="M52 99Q52 62 88 61Q118 59 150 61Q185 62 185 99Q185 136 119 136T52 99Z" fill={`url(#${id}-face)`} stroke="var(--pip-30)" strokeWidth="4"/>
      <path d="M62 91Q65 68 91 68H124" fill="none" stroke="var(--pip-31)" opacity=".56" strokeLinecap="round"/>
      <g className="pip-look" stroke="none">
      <g className="pip-eyes" fill={`url(#${id}-mint)`}><rect x="83" y="82" width="17" height="29" rx="8.5"/><rect x="136" y="82" width="17" height="29" rx="8.5"/></g>
      <g className="pip-happy" fill="none" stroke="var(--pip-32)" strokeWidth="8" strokeLinecap="round"><path d="M81 101Q91 81 101 101M134 101Q144 81 154 101"/></g>
      <path d="M109 110Q118 121 127 110" stroke="var(--pip-33)" fill="none" strokeWidth="5" strokeLinecap="round"/>
      <path d="M75 110h6M155 110h6" stroke="var(--pip-34)" strokeWidth="5" strokeLinecap="round"/>
      </g></g><g className="pip-arm"><use href={`#${id}-hand`}/></g></g>
    </svg>
  );
}
