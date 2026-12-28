// Tên thiết bị đang dùng ("Windows · Chrome") đọc từ User-Agent của trình duyệt, chỉ để hiện ở mục Phiên đăng nhập, không gửi đi.
const SYSTEMS: [RegExp, string][] = [
  [/iPhone|iPod/, "iPhone"], [/iPad/, "iPad"], [/Android/, "Android"], [/Windows/, "Windows"], [/Mac OS X|Macintosh/, "macOS"], [/CrOS/, "ChromeOS"], [/Linux/, "Linux"],
];
const BROWSERS: [RegExp, string][] = [
  [/Edg(e|A|iOS)?\//, "Edge"], [/OPR\/|Opera/, "Opera"], [/SamsungBrowser\//, "Samsung Internet"], [/coc_coc_browser/i, "Cốc Cốc"],
  [/Firefox\/|FxiOS\//, "Firefox"], [/Chrome\/|CriOS\//, "Chrome"], [/Safari\//, "Safari"],
];

export function deviceName(ua: string): string {
  const pick = (list: [RegExp, string][]) => list.find(([re]) => re.test(ua))?.[1];
  return [pick(SYSTEMS), pick(BROWSERS)].filter(Boolean).join(" · ") || "Trình duyệt hiện tại";
}
