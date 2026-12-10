import React, { Suspense } from "react";
import { PortalShell } from "@/components/layout/PortalShell";
import { PageSkeleton } from "@/components/ui/Skeleton";

export default function PortalGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PortalShell>{children}</PortalShell>
    </Suspense>
  );
}
