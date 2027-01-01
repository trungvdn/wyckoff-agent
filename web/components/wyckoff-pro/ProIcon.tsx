// Biểu tượng của trang Phương pháp Wyckoff, nét vẽ chép từ mockup Wyckoff Pro V4.
const PATHS = {
  draw: "M4 20l1-5L16 4l4 4L9 19z M13 7l4 4 M14 20h6",
  panelLeft: "M3 4h18v16H3z M9 4v16 M5.5 8h1 M5.5 11h1",
  panelRight: "M3 4h18v16H3z M15 4v16 M17.5 8h1 M17.5 11h1",
  list: "M8 6h12M8 12h12M8 18h12 M4 6h.01M4 12h.01M4 18h.01",
  cross: "M12 2v6m0 8v6M2 12h6m8 0h6 M12 9a3 3 0 1 1-.01 0",
  hline: "M2 12h8m4 0h8M10 10h4v4h-4z",
  slope: "M5 17L17 5M2 16h4v4H2zM17 3h4v4h-4z",
  ruler: "M2 16L16 2l6 6L8 22zM7 12l3 3m0-6 2 2m1-5 3 3",
  range: "M7 6h13v10M17 18H4V8M2 4h4v4H2zM18 16h4v4h-4z",
  label: "M3 6h18v12H3zM7 10h10M7 14h6",
  text: "M5 7V4h14v3M12 4v16M9 20h6",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5",
  shade: "M12 2C8 8 4 12 5 16a7.3 7.3 0 0 0 14 0C20 12 16 7 12 2Z M9 16q1 2 3 2",
  zones: "M3 4h18v5H3zM3 15h18v5H3z",
  undo: "M3 10h12a5 5 0 0 1 0 10h-3 M9 4l-6 6 6 6",
  fold: "M4 4v16M16 6l-6 6 6 6",
  eye: "M2 12Q12-3 22 12Q12 27 2 12ZM12 9a3 3 0 1 1-.01 0",
  star: "M12 2l3 7 7 .6-5.4 5 1.6 7-6.2-3.8-6.2 3.8 1.6-7L2 9.6 9 9z",
  scan: "M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6 M2 12h20",
  bars: "M5 5v15 M3 8h4v8H3z M12 2v15 M10 5h4v7h-4z M19 7v15 M17 10h4v8h-4z",
  spark: "M10 3Q10 12 1 13Q10 14 10 23Q11 14 19 13Q11 12 10 3Z M19 1v7 M16 4h6",
  pen: "M4 16L17 3l4 4L8 20l-5 1z M14 6l4 4",
  note: "M4 4h16v10l-6 6H4z M20 14h-6v6 M8 9h8 M8 13h3",
  minus: "M5 12h14",
  grip: "M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01",
  bell: "M4 17h16l-2-4V9a6 6 0 0 0-12 0v4z M10 20q2 3 4 0",
  search: "M16 16l5 5 M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0",
  history: "M3 4v6h6 M3 10a9 9 0 1 1 1 7 M12 7v5l3 2",
  full: "M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6",
  exit: "M9 3v6H3 M21 9h-6V3 M15 21v-6h6 M3 15h6v6",
  down: "M2 6l8 8 4-4 8 8m-7 0h7v-7",
  up: "M2 18l8-8 4 4 8-8m-7 0h7v7",
  chart: "M3 20v-6m6 6V5m6 15V9m6 11V2",
  box: "M3 5h18v14H3z M3 12h18",
  flag: "M5 22V3q4-2 8 0t8 0v11q-4 2-8 0t-8 0",
  layers: "M2 7l10-5 10 5-10 5z M2 12l10 5 10-5 M2 17l10 5 10-5",
  reset: "M4 4v6h6 M4 10a8 8 0 1 1 1 7",
  close: "M5 5l14 14 M19 5L5 19",
  check: "M4 12l6 6L20 6",
  live: "M12 11v2 M8 8a6 6 0 0 0 0 8 M16 8a6 6 0 0 1 0 8 M4.5 4.5a11 11 0 0 0 0 15 M19.5 4.5a11 11 0 0 1 0 15",
} as const;

export type ProIconName = keyof typeof PATHS;

export function ProIcon({ name, size = 17, className, filled = false }: { name: ProIconName; size?: number; className?: string; filled?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d={PATHS[name]} />
    </svg>
  );
}
