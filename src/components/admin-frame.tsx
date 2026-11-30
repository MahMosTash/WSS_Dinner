import type { ReactNode } from "react";
import { prisma } from "@/lib/prisma";
import { requireAdminPage } from "@/server/session-guards";
import { AdminShell } from "@/components/admin-shell";

export async function AdminFrame({
  children,
}: {
  children: (admin: Awaited<ReturnType<typeof requireAdminPage>>) => Promise<ReactNode> | ReactNode;
}) {
  const admin = await requireAdminPage();
  const pendingPaymentsCount = await prisma.payment.count({
    where: {
      OR: [{ status: "PENDING" }, { postDeadlineFlag: true, postDeadlineResolvedAt: null }],
    },
  });
  return (
    <AdminShell adminName={admin.displayName} pendingPaymentsCount={pendingPaymentsCount}>
      {await children(admin)}
    </AdminShell>
  );
}
