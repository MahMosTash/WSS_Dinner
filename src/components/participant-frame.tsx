import type { ReactNode } from "react";
import { prisma } from "@/lib/prisma";
import { requireParticipantPage } from "@/server/session-guards";
import { ParticipantShell } from "@/components/participant-shell";

export async function ParticipantFrame({
  children,
}: {
  children: (user: Awaited<ReturnType<typeof requireParticipantPage>>) => Promise<ReactNode> | ReactNode;
}) {
  const user = await requireParticipantPage();
  const unread = await prisma.notification.count({
    where: { userId: user.id, readAt: null },
  });
  return (
    <ParticipantShell user={{ displayName: user.displayName, role: user.role }} unreadCount={unread}>
      {await children(user)}
    </ParticipantShell>
  );
}
