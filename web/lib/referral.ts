// Mở tài khoản thật qua link giới thiệu (#87, docs/referral.md). Danh sách đối tác dùng chung cho menu trái và trang
// Đầu tư giả lập: nhớ trong lần tải trang để các nơi không gọi API nhiều lần; lỗi thì bỏ nhớ để lần sau hỏi lại.
// Trang Đầu tư giả lập tải sẵn ở server (`initial`) để lời mời có từ lần vẽ đầu, không đẩy hàng đầu trang (CLS).
import { useEffect, useState } from "react";
import { getPartners } from "@/lib/api";
import type { PartnersInfo } from "@/lib/types";

/** Chỗ đặt nút, gửi kèm `vi-tri` để đếm lượt bấm theo vị trí (PLACEMENTS ở wyckoff/partners.py) */
export type ReferralPlacement = "sidebar" | "paper_account" | "paper_footer" | "paper_banner" | "certificate";

let cached: Promise<PartnersInfo | null> | null = null;

function loadPartners(): Promise<PartnersInfo | null> {
  if (!cached) {
    cached = getPartners().catch(() => {
      cached = null;
      return null;
    });
  }
  return cached;
}

function shown(info: PartnersInfo | null | undefined): PartnersInfo | null {
  return info && info.eligible && !info.connected && info.partners.length > 0 ? info : null;
}

/**
 * Đối tác để hiện lời mời; null khi chưa tải xong, lỗi, `active` false, admin tắt link hoặc người dùng đã kết nối DNSE.
 * `initial`: kết quả server đã tải (undefined là chưa tải): dùng ngay và làm bộ nhớ chung cho các nơi khác.
 */
export function useReferralPartners(active = true, initial?: PartnersInfo | null): PartnersInfo | null {
  const [info, setInfo] = useState<PartnersInfo | null | undefined>(initial);
  useEffect(() => {
    if (!active) return;
    if (initial !== undefined) {
      if (initial && !cached) cached = Promise.resolve(initial);
      return;
    }
    let alive = true;
    loadPartners().then((p) => { if (alive) setInfo(p); });
    return () => { alive = false; };
  }, [active, initial]);
  return active ? shown(info) : null;
}

/** Link mở tài khoản: server ghi lượt bấm rồi chuyển hướng tới trang của CTCK với mã theo dõi ngẫu nhiên. */
export function partnerGoHref(code: string, placement: ReferralPlacement): string {
  return `/api/partners/go/${encodeURIComponent(code)}?vi-tri=${placement}`;
}
