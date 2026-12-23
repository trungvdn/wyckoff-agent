import { JourneySkeleton } from "@/components/journey/JourneySkeleton";
import { SetStatus } from "@/components/layout/StatusContext";

export default function Loading() {
  return (
    <>
      <SetStatus kind="loading" text="Đang tải hành trình…" />
      <JourneySkeleton />
    </>
  );
}
