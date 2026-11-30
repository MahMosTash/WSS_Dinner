import "dotenv/config";
import { prisma } from "../src/lib/prisma";

async function main() {
  const raw = process.argv[2]?.trim().replace(/^@/, "").toLowerCase();
  if (!raw) {
    console.error("Usage: npm run admin:promote -- <username>");
    process.exit(1);
  }
  const user = await prisma.user.findFirst({
    where: {
      OR: [{ username: raw }, { telegramUsername: raw }],
    },
  });
  if (!user) {
    console.error(`User '${raw}' not found.`);
    process.exit(1);
  }
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { role: "ADMIN" },
    select: { id: true, username: true, telegramUsername: true, displayName: true, role: true },
  });
  await prisma.auditLog.create({
    data: {
      actorId: updated.id,
      action: "admin.promote",
      entityType: "user",
      entityId: updated.id,
      payload: JSON.stringify({ username: updated.username, role: "ADMIN" }),
    },
  });
  console.log("Promoted to ADMIN:", JSON.stringify(updated));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
