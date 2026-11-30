import { Suspense } from "react";
import Link from "next/link";
import { Users } from "lucide-react";
import { ParticipantFrame } from "@/components/participant-frame";
import { EmptyState, PageSkeleton, ToneNotice } from "@/components/ui";
import { lookupGroupByInviteCode, myGroupState } from "@/server/services/groups";
import { getParticipation } from "@/server/services/participation";
import { getSettings } from "@/server/gate";
import { participantMutationsAllowed } from "@/lib/domain/deadline";
import { faNum } from "@/lib/format";
import { JoinByLinkClient } from "./join-code-client";

async function JoinGroupByCodeContent({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;

  return (
    <ParticipantFrame>
      {async (user) => {
        const [group, groupState, participation, settings] = await Promise.all([
          lookupGroupByInviteCode(code),
          myGroupState(user),
          getParticipation(user.id),
          getSettings(),
        ]);

        if (!group) {
          return (
            <EmptyState
              title="لینک یا کد دعوت معتبر نیست"
              description="ممکن است کد دعوت تغییر کرده باشد یا این گروه دیگر فعال نباشد."
              action={
                <Link href="/groups" className="btn-secondary">
                  بازگشت به صفحه گروه‌ها
                </Link>
              }
            />
          );
        }

        const alreadyMember = group.members.some((m) => m.userId === user.id);
        const inAnotherGroup =
          groupState.current.kind === "GROUP" && groupState.current.groupId !== group.id;
        const isFull = Boolean(group.capacity && group.memberCount >= group.capacity);
        const canEdit = participantMutationsAllowed({
          now: new Date(),
          deadline: settings.orderingDeadlineAt,
          orderingOpen: settings.orderingOpen,
          isAdmin: user.role === "ADMIN",
        });

        let disabledReason: string | null = null;
        if (!canEdit) disabledReason = "مهلت ثبت سفارش گذشته یا ثبت سفارش فعلاً بسته است.";
        else if (inAnotherGroup)
          disabledReason = `شما در حال حاضر عضو گروه «${groupState.current.groupName}» هستید. ابتدا باید از گروه فعلی خارج شوید.`;
        else if (participation.attendance === "NOT_ATTENDING")
          disabledReason = "وضعیت حضور شما «عدم حضور» ثبت شده است. ابتدا حضور خود را در پروفایل تغییر دهید.";
        else if (groupState.hasIndividualBlockingPayments)
          disabledReason = "برای سفارش فردی شما پرداخت ثبت شده است؛ تغییر گروه فقط از طریق برگزارکننده ممکن است.";
        else if (isFull) disabledReason = "ظرفیت این گروه تکمیل است.";

        return (
          <div className="mx-auto max-w-lg space-y-5">
            <header className="pb-3 border-b border-border">
              <p className="text-xs text-muted">دعوت به گروه شام</p>
              <h1 className="mt-0.5 text-xl font-bold text-ink-deep">{group.name}</h1>
              {group.description && (
                <p className="mt-1 text-sm text-muted">{group.description}</p>
              )}
            </header>

            <section className="surface p-5 space-y-4">
              <div className="flex items-center justify-between text-sm">
                <span className="inline-flex items-center gap-1.5 text-muted">
                  <Users className="h-4 w-4" aria-hidden="true" />
                  <span>اعضای فعلی</span>
                </span>
                <span className="font-semibold text-ink-deep tabular-nums">
                  {faNum(group.memberCount)}
                  {group.capacity ? ` از ${faNum(group.capacity)}` : ""} نفر
                </span>
              </div>

              <p className="text-xs text-muted">
                {group.members.map((m) => m.displayName).join("، ")}
              </p>

              <div className="pt-3 border-t border-border">
                {alreadyMember ? (
                  <ToneNotice tone="success" title="شما عضو این گروه هستید">
                    <Link href={`/groups/${group.id}`} className="font-semibold underline">
                      ورود به صفحه گروه
                    </Link>
                  </ToneNotice>
                ) : (
                  <JoinByLinkClient
                    inviteCode={group.inviteCode}
                    groupName={group.name}
                    hasIndividualItems={groupState.hasIndividualItems}
                    disabled={disabledReason !== null}
                    disabledReason={disabledReason}
                  />
                )}
              </div>
            </section>

            <Link href="/groups" className="block text-center text-xs text-muted hover:text-ink">
              بازگشت به فهرست گروه‌ها
            </Link>
          </div>
        );
      }}
    </ParticipantFrame>
  );
}

export default function JoinGroupByCodePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <JoinGroupByCodeContent params={params} />
    </Suspense>
  );
}
