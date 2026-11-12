import Link from "next/link";
import type { ReactNode } from "react";

// Hiển thị Markdown của văn bản pháp lý (config/legal/*.md): tiêu đề ##/###, đoạn văn, danh sách - và 1.,
// bảng, **đậm**, [link](đường dẫn). Dựng thành phần tử React, không chèn HTML thô.

function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1] !== undefined) {
      out.push(<strong key={`${key}-${i++}`} className="font-semibold text-fg">{m[1]}</strong>);
    } else {
      const href = m[3];
      const cls = "text-pos underline-offset-2 hover:underline";
      out.push(href.startsWith("/")
        ? <Link key={`${key}-${i++}`} href={href} className={cls}>{m[2]}</Link>
        : <a key={`${key}-${i++}`} href={href} className={cls} rel="noopener noreferrer" target="_blank">{m[2]}</a>);
    }
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const cells = (row: string) => row.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

export function Markdown({ source }: { source: string }) {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const key = `b${i}`;
    if (!line.trim()) { i++; continue; }
    const h = /^(#{2,3})\s+(.*)$/.exec(line);
    if (h) {
      blocks.push(h[1] === "##"
        ? <h2 key={key} className="m-0 mt-4 text-base font-semibold text-fg">{inline(h[2], key)}</h2>
        : <h3 key={key} className="m-0 mt-2 text-sm font-semibold text-fg">{inline(h[2], key)}</h3>);
      i++;
      continue;
    }
    if (line.trim().startsWith("|")) {
      const rows: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) rows.push(lines[i++]);
      const [head, , ...body] = rows;
      blocks.push(
        <div key={key} className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-left">
            <thead><tr>{cells(head).map((c, j) => <th key={j} className="border-b border-line px-3 py-2 text-xs font-semibold text-muted">{inline(c, `${key}h${j}`)}</th>)}</tr></thead>
            <tbody>{body.map((r, k) => <tr key={k}>{cells(r).map((c, j) => <td key={j} className="border-b border-line px-3 py-2 align-top">{inline(c, `${key}r${k}c${j}`)}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      );
      continue;
    }
    const ordered = /^\d+\.\s/.test(line);
    if (ordered || /^-\s/.test(line)) {
      const items: string[] = [];
      const re = ordered ? /^\d+\.\s+/ : /^-\s+/;
      while (i < lines.length && re.test(lines[i])) items.push(lines[i++].replace(re, ""));
      const cls = "m-0 grid gap-1.5 pl-5";
      const lis = items.map((t, j) => <li key={j}>{inline(t, `${key}l${j}`)}</li>);
      blocks.push(ordered ? <ol key={key} className={`${cls} list-decimal`}>{lis}</ol> : <ul key={key} className={`${cls} list-disc`}>{lis}</ul>);
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{2,3}\s|\||-\s|\d+\.\s)/.test(lines[i])) para.push(lines[i++]);
    blocks.push(<p key={key} className="m-0">{inline(para.join(" "), key)}</p>);
  }
  return <div className="flex flex-col gap-3 leading-relaxed text-fg-2">{blocks}</div>;
}
