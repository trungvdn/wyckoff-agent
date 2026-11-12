import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

// Tài liệu dùng khối ``` để nhấn một câu hoặc vẽ sơ đồ mũi tên, không phải code: hiển thị thành ô nhấn.
const COMPONENTS: Components = {
  h1: ({ children }) => <h3 className="mt-8 mb-3 text-xl font-semibold text-fg first:mt-0">{children}</h3>,
  h2: ({ children }) => <h4 className="mt-7 mb-2 text-lg font-semibold text-fg">{children}</h4>,
  h3: ({ children }) => <h5 className="mt-6 mb-2 text-base font-semibold text-fg">{children}</h5>,
  p: ({ children }) => <p className="my-2.5 leading-relaxed text-fg-2">{children}</p>,
  ul: ({ children }) => <ul className="my-3 flex list-disc flex-col gap-1.5 pl-6 text-fg-2 marker:text-pos">{children}</ul>,
  ol: ({ children }) => <ol className="my-3 flex list-decimal flex-col gap-1.5 pl-6 text-fg-2 marker:text-muted">{children}</ol>,
  blockquote: ({ children }) => <blockquote className="my-4 border-l-4 border-event pl-4 text-fg [&_p]:text-fg">{children}</blockquote>,
  hr: () => <hr className="my-6 border-line" />,
  strong: ({ children }) => <strong className="font-semibold text-fg">{children}</strong>,
  pre: ({ children }) => (
    <pre className="my-3 w-fit max-w-full overflow-x-auto rounded-lg border border-line-strong bg-sunken px-4 py-2.5 font-sans text-[15px] leading-relaxed font-medium whitespace-pre-wrap text-fg">
      {children}
    </pre>
  ),
  code: ({ children }) => <code className="font-sans">{children}</code>,
  table: ({ children }) => <div className="my-4 overflow-x-auto"><table className="w-full border-collapse text-left text-sm">{children}</table></div>,
  th: ({ children }) => <th className="border-b border-line-strong px-3 py-2 font-semibold text-fg">{children}</th>,
  td: ({ children }) => <td className="border-b border-line px-3 py-2 align-top text-fg-2">{children}</td>,
  // Tài liệu không có liên kết ngoài; nếu có thì mở thẻ mới và không gửi referrer
  a: ({ children, href }) => <a href={href} target="_blank" rel="noreferrer noopener" className="text-pos underline">{children}</a>,
};

/** Nguyên văn bài học. react-markdown không dựng HTML thô trong Markdown nên nội dung không chèn được script. */
export function LessonReading({ markdown }: { markdown: string }) {
  return (
    <article className="mx-auto w-full max-w-[72ch] text-[15px]">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={COMPONENTS}>{markdown}</ReactMarkdown>
    </article>
  );
}
