"use client";

// Bảng thuật ngữ của biểu đồ.
import { LessonLink } from "@/components/course/LessonLink";
import { ProDialog } from "./ProDialog";

export const SAVE_ERROR = "Trình duyệt không cho lưu. Hãy bật bộ nhớ của trang rồi thử lại.";

const TERMS: [string, string][] = [
  ["SC · Selling Climax", "Cao trào bán: nến giảm mạnh, khối lượng rất lớn sau một nhịp giảm dài."],
  ["AR · Automatic Rally", "Nhịp hồi tự động sau cao trào bán, thường tạo biên trên của vùng giá."],
  ["ST · Secondary Test", "Giá quay lại kiểm tra vùng cao trào, thường với khối lượng nhỏ hơn."],
  ["Spring", "Giá thủng biên dưới rồi nhanh chóng quay lại vào vùng."],
  ["Test", "Lần kiểm tra lại sau Spring, khối lượng cạn cho biết phía bán yếu đi."],
  ["SOS · Sign of Strength", "Giá vượt biên trên với khối lượng lớn. LPS là nhịp lùi về ngay sau đó."],
  ["UT, UTAD · Upthrust", "Giá vượt biên trên rồi rơi trở lại vùng: phía mua không giữ được."],
  ["SOW · Sign of Weakness", "Giá phá biên dưới với khối lượng lớn và 15 phiên sau không lấy lại được biên này; trước đó cú phá còn có thể là Spring. LPSY là nhịp hồi yếu ngay sau đó."],
  ["Pha A–E", "A dừng xu hướng cũ, B xây nền, C thử lần cuối, D rời khỏi vùng, E chạy xu hướng mới."],
  ["Dấu hỏi, ví dụ SC?", "Tín hiệu còn chờ xác nhận, có thể bị bác bỏ khi có thêm phiên mới."],
];

export function GlossaryDialog({ onClose }: { onClose: () => void }) {
  return (
    <ProDialog title="Đọc ký hiệu trên biểu đồ" onClose={onClose}>
      <dl className="m-0">
        {TERMS.map(([term, text]) => <div key={term} className="py-2"><dt className="font-semibold text-fg"><LessonLink group="events" label={term.split(/[ ,]/)[0]}>{term}</LessonLink></dt><dd className="m-0">{text}</dd></div>)}
      </dl>
    </ProDialog>
  );
}
