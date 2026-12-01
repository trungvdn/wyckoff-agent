import type { Metadata } from "next";
import { ActivateForm } from "@/components/auth/ActivateForm";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { ApiError, getLegalDocs } from "@/lib/api";

export const metadata: Metadata = { title: "Kích hoạt tài khoản" };

/** /kich-hoat (#98): nhập mã mời tự gửi tới email đã xác minh. Thông tin đọc ở trình duyệt vì cookie kích hoạt chỉ gửi
 *  kèm /api/auth/activate*; trang server chỉ lấy phiên bản điều khoản (tài khoản tạo thẳng từ Google đồng ý ở đây). */
export default async function ActivatePage() {
  const docs = await getLegalDocs().catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err;
  });
  if (docs instanceof ApiError) return <ErrorPanel title="Không mở được trang kích hoạt" message={docs.message} />;
  return <ActivateForm docs={docs} />;
}
