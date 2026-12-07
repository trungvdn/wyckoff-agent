import { BookOpen, Hand, MapPin, type LucideIcon } from "lucide-react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

// Tài liệu dùng khối ``` để nhấn một câu hoặc vẽ sơ đồ mũi tên, không phải code: hiển thị thành ô nhấn.
const COMPONENTS: Components = {
  h1: ({ children }) => <h3 className="mt-10 mb-3 text-2xl font-semibold text-balance text-fg first:mt-0">{children}</h3>,
  h2: ({ children }) => <h4 className="mt-9 mb-3 text-xl font-semibold text-balance text-fg first:mt-0">{children}</h4>,
  h3: ({ children }) => <h5 className="mt-7 mb-2 text-lg font-semibold text-fg first:mt-0">{children}</h5>,
  p: ({ children }) => <p className="my-3 leading-[1.75] text-fg-2 first:mt-0 last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="my-3 flex list-disc flex-col gap-2 pl-6 leading-[1.7] text-fg-2 marker:text-pos last:mb-0">{children}</ul>,
  ol: ({ children }) => <ol className="my-3 flex list-decimal flex-col gap-2 pl-6 leading-[1.7] text-fg-2 marker:text-muted last:mb-0">{children}</ol>,
  blockquote: ({ children }) => <blockquote className="my-5 rounded-r-lg border-l-4 border-event bg-event-soft/50 px-4 py-3 text-fg [&_p]:text-fg">{children}</blockquote>,
  hr: () => <hr className="my-8 border-line" />,
  strong: ({ children }) => <strong className="font-semibold text-fg">{children}</strong>,
  pre: ({ children }) => (
    <pre className="my-4 w-fit max-w-full overflow-x-auto rounded-lg border border-line-strong bg-sunken px-4 py-2.5 font-sans text-[15px] leading-relaxed font-medium whitespace-pre-wrap text-fg">
      {children}
    </pre>
  ),
  code: ({ children }) => <code className="font-sans">{children}</code>,
  table: ({ children }) => <div className="my-5 overflow-x-auto"><table className="w-full border-collapse text-left text-sm">{children}</table></div>,
  th: ({ children }) => <th className="border-b border-line-strong px-3 py-2 font-semibold text-fg">{children}</th>,
  td: ({ children }) => <td className="border-b border-line px-3 py-2 align-top text-fg-2">{children}</td>,
  // Tài liệu không có liên kết ngoài; nếu có thì mở thẻ mới và không gửi referrer
  a: ({ children, href }) => <a href={href} target="_blank" rel="noreferrer noopener" className="text-pos underline">{children}</a>,
};

type Kind = "concept" | "example" | "practice";

/** Mục "### ..." mở đầu bằng các cụm này trong tài liệu bài học được dựng thành khối nhấn. */
const CALLOUTS: { kind: Kind; match: RegExp }[] = [
  { kind: "concept", match: /^(Khái niệm( cốt lõi)?)(?=$|\s*\()/i },
  { kind: "example", match: /^(Ví dụ( thực tế)?( Việt Nam)?)(?=$|\s*\()/i },
  { kind: "practice", match: /^(Tương tác)(?=$|\s*\()/i },
];

const STYLE: Record<Kind, { title: string; icon: LucideIcon; box: string; head: string }> = {
  concept: { title: "Khái niệm cốt lõi", icon: BookOpen, box: "border-pos bg-pos/7", head: "text-pos-hover" },
  example: { title: "Ví dụ thực tế Việt Nam", icon: MapPin, box: "border-event bg-event-soft/60", head: "text-event" },
  practice: { title: "Thử làm", icon: Hand, box: "border-macro bg-macro/5", head: "text-macro" },
};

interface Block {
  kind: Kind | null;
  /** Phụ chú trong ngoặc của tiêu đề, ví dụ "3 phút" */
  note?: string;
  text: string;
}

/** Cắt bài theo tiêu đề cấp 1–3: mục khớp `CALLOUTS` thành khối riêng, phần còn lại giữ nguyên (bỏ qua `#` trong khối ```). */
function splitCallouts(markdown: string): Block[] {
  const blocks: Block[] = [{ kind: null, text: "" }];
  let fence = false;
  for (const line of markdown.split("\n")) {
    if (line.startsWith("```")) fence = !fence;
    const heading = fence ? null : /^(#{1,3})\s+(.*?)\s*$/.exec(line);
    if (heading) {
      const found = heading[1] === "###" ? CALLOUTS.find((c) => c.match.test(heading[2])) : undefined;
      if (found) {
        blocks.push({ kind: found.kind, note: /\(([^)]*)\)\s*$/.exec(heading[2])?.[1], text: "" });
        continue;
      }
      if (blocks[blocks.length - 1].kind) blocks.push({ kind: null, text: "" });
    }
    blocks[blocks.length - 1].text += `${line}\n`;
  }
  return blocks.filter((b) => b.text.trim());
}

const Markdown = ({ text }: { text: string }) => <ReactMarkdown remarkPlugins={[remarkGfm]} components={COMPONENTS}>{text}</ReactMarkdown>;

/** Nguyên văn bài học theo kiểu bài báo. react-markdown không dựng HTML thô trong Markdown nên nội dung không chèn được script. */
export function LessonReading({ markdown }: { markdown: string }) {
  return (
    <article className="mx-auto w-full max-w-3xl text-base tabular-nums">
      {splitCallouts(markdown).map((b, i) => {
        if (!b.kind) return <Markdown key={i} text={b.text} />;
        const s = STYLE[b.kind];
        const Icon = s.icon;
        return (
          <section key={i} className={`my-5 first:mt-0 last:mb-0 rounded-r-xl border-l-4 px-4 py-4 sm:px-6 ${s.box}`}>
            <h5 className={`m-0 mb-2 flex flex-wrap items-center gap-2 text-sm font-semibold ${s.head}`}>
              <Icon size={16} aria-hidden="true" />
              {s.title}
              {b.note && <span className="font-normal text-muted">{b.note}</span>}
            </h5>
            <Markdown text={b.text} />
          </section>
        );
      })}
    </article>
  );
}
