import { prisma } from "@/lib/prisma";

export async function notify(input: {
  userId: string;
  title: string;
  body: string;
  href?: string;
}) {
  await prisma.notification.create({ data: input });
}

export async function notifyMany(
  userIds: string[],
  message: { title: string; body: string; href?: string },
) {
  if (userIds.length === 0) return;
  await prisma.notification.createMany({
    data: userIds.map((userId) => ({ userId, ...message })),
  });
}
