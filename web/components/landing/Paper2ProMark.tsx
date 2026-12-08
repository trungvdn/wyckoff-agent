import Image from "next/image";

/** Riêng ngôi sao của logo Paper2Pro (ảnh 395×389), dùng trang trí trong khung minh họa và trạm Đích đến của trang giới thiệu. */
export function Paper2ProMark({ className = "" }: { className?: string }) {
  return <Image src="/images/logo-paper2pro-mark.png" alt="" width={395} height={389} unoptimized draggable={false} className={`select-none ${className}`} />;
}
