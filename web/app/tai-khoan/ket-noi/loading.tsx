import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";

// Khung giữ chỗ của Kết nối DNSE: một thẻ, không mượn khung Hồ sơ & Tổng quan của /tai-khoan.
export default function Loading() {
  return (
    <Card aria-busy="true">
      <Skeleton className="h-4 w-36" />
      <Skeleton className="h-4 w-80 max-w-full" />
      <Skeleton className="h-11 w-48" />
    </Card>
  );
}
