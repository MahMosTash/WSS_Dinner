import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getParticipation } from "@/server/services/participation";

export async function requireParticipantPage(opts?: { allowUnboarded?: boolean; allowPasswordChange?: boolean }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword && !opts?.allowPasswordChange) {
    redirect("/change-password");
  }
  if (!opts?.allowUnboarded && user.role !== "ADMIN") {
    const participation = await getParticipation(user.id);
    if (!participation.onboardedAt) redirect("/onboarding");
  }
  return user;
}

export async function requireAdminPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword) redirect("/change-password");
  if (user.role !== "ADMIN") redirect("/");
  return user;
}
