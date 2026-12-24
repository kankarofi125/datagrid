import { PageSkeleton } from "@/components/admin/tables";

export default function Loading() {
  return <PageSkeleton rows={4} chips />;
}
