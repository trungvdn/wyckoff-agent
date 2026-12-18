"use client";

import { useState } from "react";
import { Brain, RotateCcw } from "lucide-react";
import { FOCUS } from "./parts";

const questions = {
  orders: ["Lệnh nào còn chờ khớp toàn bộ?", ["FPT", "MWG", "HPG"], "MWG", "MWG đang chờ khớp. HPG mới khớp một phần."],
  market: ["VN-Index trong ví dụ đang biến động thế nào?", ["Tăng", "Giảm", "Đứng giá"], "Tăng", "Dấu cộng trước mức thay đổi cho biết chỉ số tăng."],
  alerts: ["Tin Telegram có kèm giá vốn không?", ["Có", "Không"], "Không", "Tin chỉ nêu mã, quy tắc và ngày để bảo vệ thông tin cá nhân."],
  analysis: ["Điểm nào được khoanh dưới hỗ trợ?", ["SC", "AR", "Spring"], "Spring", "Vòng tròn đánh dấu Spring dưới đường hỗ trợ màu vàng."],
  study: ["Khóa nào đã hoàn thành trong ví dụ?", ["Nhập môn", "Wyckoff"], "Nhập môn", "Thanh tiến độ của khóa Nhập môn đã đầy."],
  games: ["Trò nào luyện đọc nến đối kháng?", ["Đấu Trường Nến Mù", "Tín Hiệu Vĩ Mô"], "Đấu Trường Nến Mù", "Đấu Trường Nến Mù cho phép hai người thi đọc nến."],
} as const;

export function FeatureQuiz({ topic }: { topic: keyof typeof questions }) {
  const [answer, setAnswer] = useState("");
  const [question, options, correct, note] = questions[topic];
  const done = answer === correct;
  return (
    <fieldset className="pt-1" aria-label={question}>
      <div className="flex items-start gap-2 text-sm font-semibold">
        <Brain className="size-5 shrink-0 text-pos" />{question}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {options.map(option => (
          <button type="button" key={option} aria-pressed={answer === option} onClick={() => setAnswer(option)}
            className={`cursor-pointer rounded-lg border px-3 py-2.5 text-[13px] font-semibold ${FOCUS} ${answer !== option
              ? "border-line bg-sunken hover:border-line-strong" : done ? "border-pos bg-pos-soft text-path-4" : "border-neg text-neg"}`}>
            {option}
          </button>
        ))}
        <button type="button" aria-label="Làm lại câu hỏi" disabled={!answer} onClick={() => setAnswer("")}
          className={`ml-auto grid size-10 cursor-pointer place-items-center rounded-lg text-muted hover:text-fg disabled:invisible ${FOCUS}`}>
          <RotateCcw size={15} />
        </button>
      </div>
      <p aria-live="polite" className="mt-2 min-h-10 text-[13px] leading-5 text-muted">
        {answer && (done ? <><b className="text-path-4">Chính xác! </b>{note}</> : "Chưa đúng. Xem lại ví dụ rồi thử lần nữa nhé.")}
      </p>
    </fieldset>
  );
}
