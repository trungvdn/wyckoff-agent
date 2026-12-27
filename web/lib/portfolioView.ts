// Hai lựa chọn hiển thị của tab Danh mục giả lập, lưu ở localStorage của máy này: ẩn số tiền, thu gọn phần tổng quan. Trạng thái gắn
// vào <html data-pf-masked> và <html data-pf-collapsed>; PORTFOLIO_VIEW_SCRIPT chạy trong <head> trước khi vẽ nên tải lại trang
// không lóe số tiền và không giật bố cục. CSS ở globals.css (`.pf-private`, `.pf-overview`), hàm đổi trạng thái ở
// components/paper/portfolio/chrome.ts.
export const PF_FLAGS = {
  masked: { key: "paper-portfolio-masked", attr: "data-pf-masked" },
  collapsed: { key: "paper-portfolio-collapsed", attr: "data-pf-collapsed" },
} as const;

export const PORTFOLIO_VIEW_SCRIPT = `try{${JSON.stringify(Object.values(PF_FLAGS).map((f) => [f.key, f.attr]))}.forEach(function(f){if(localStorage.getItem(f[0])==="1")document.documentElement.setAttribute(f[1],"")})}catch(e){}`;
