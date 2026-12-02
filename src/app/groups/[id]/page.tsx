import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Crown, Globe, Lock } from "lucide-react";
import { ParticipantFrame } from "@/components/participant-frame";
import { LedgerRow, OrderStatusLabel, PageSkeleton, ToneNotice } from "@/components/ui";
import { groupDetail, listUsersForGroupInvite } from "@/server/services/groups";
import { getSettings } from "@/server/gate";
import { participantMutationsAllowed } from "@/lib/domain/deadline";
import { AppError } from "@/lib/errors";
import { faNum, toman } from "@/lib/format";
import {
  CancelInviteButton,
  GroupInviteLinkBox,
  InviteMemberDirectory,
  LeaveGroupButton,
  TransferOwnerForm,
} from "./group-detail-client";

const ATT_SHORT = {
  ATTENDING: "حاضر",
  PENDING: "نامشخص",
  NOT_ATTENDING: "عدم حضور",
} as const;

async function GroupDetailContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <ParticipantFrame>
      {async (user) => {
        let data;
        try {
          data = await groupDetail(user, id);
        } catch (err) {
          if (err instanceof AppError && (err.status === 404 || err.status === 403)) {
            notFound();
          }
          throw err;
        }

        const settings = await getSettings();
        const canEdit = participantMutationsAllowed({
          now: new Date(),
          deadline: settings.orderingDeadlineAt,
          orderingOpen: settings.orderingOpen,
          isAdmin: user.role === "ADMIN",
        });

        const { group, isMember, isOwner, bundle } = data;
        if (!bundle) notFound();

        const canManageInvites = isOwner || user.role === "ADMIN";
        const invitableUsers = canManageInvites ? await listUsersForGroupInvite(group.id) : [];

        const hasBlockingPayments = bundle.order.payments.some(
          (p) => p.status === "PENDING" || p.status === "APPROVED",
        );
        const otherMembers = bundle.members.filter((m) => m.userId !== group.ownerId);

        return (
          <div className="space-y-6">
            <header className="pb-4 border-b border-border flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  {group.visibility === "PUBLIC" ? (
                    <Globe className="h-4 w-4 text-muted" aria-hidden="true" />
                  ) : (
                    <Lock className="h-4 w-4 text-muted" aria-hidden="true" />
                  )}
                  <h1 className="text-xl font-bold text-ink-deep">{group.name}</h1>
                </div>
                {group.description && (
                  <p className="mt-1 text-sm text-muted">{group.description}</p>
                )}
                <p className="mt-1 text-xs text-faint">
                  {group.visibility === "PUBLIC" ? "گروه عمومی" : "گروه خصوصی"} ·{" "}
                  {faNum(bundle.counts.originalParticipants)} عضو حاضر · {faNum(bundle.counts.plusOnes)} همراه · مجموع{" "}
                  {faNum(bundle.counts.totalAttendees)} نفر
                </p>
              </div>

              <div className="flex items-center gap-2">
                <OrderStatusLabel status={bundle.status} />
                {isMember && (
                  <Link href="/order" className="btn-primary btn-sm">
                    سفارش گروه
                  </Link>
                )}
              </div>
            </header>

            <div className="grid gap-6 lg:grid-cols-12">
              <div className="lg:col-span-7 space-y-5">
                {/* Members list */}
                <section className="space-y-2.5">
                  <h2 className="text-sm font-semibold text-ink-deep">
                    اعضای گروه ({faNum(bundle.members.length)}
                    {settings.groupSizeLimit ? ` از ${faNum(settings.groupSizeLimit)}` : ""})
                  </h2>
                  <div className="surface divide-y divide-border">
                    {bundle.members.map((m) => (
                      <div key={m.userId} className="px-4 py-3 flex items-center justify-between gap-3 text-sm">
                        <div>
                          <p className="font-medium text-ink-deep flex items-center gap-1.5">
                            <span>{m.displayName}</span>
                            {m.userId === group.ownerId && (
                              <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-brand">
                                <Crown className="h-3 w-3" aria-hidden="true" />
                                مالک
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-muted mt-0.5">
                            {ATT_SHORT[m.attendance]}
                            {m.plusOne ? " · همراه دارد (+۱ نفر، بدون بودجه اضافه)" : ""}
                          </p>
                        </div>
                        <span className="text-xs font-medium tabular-nums text-ink">
                          {m.attendance === "ATTENDING" ? toman(m.budgetToman) : "۰ تومان"}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Invite link / code (visible to group members & admin) */}
                {(isMember || user.role === "ADMIN") && group.inviteCode && (
                  <section className="surface p-5">
                    <GroupInviteLinkBox
                      groupId={group.id}
                      initialCode={group.inviteCode}
                      canRegenerate={canEdit && canManageInvites}
                    />
                  </section>
                )}

                {/* Owner invite management */}
                {canManageInvites && (
                  <section className="surface p-5 space-y-4">
                    <InviteMemberDirectory users={invitableUsers} disabled={!canEdit} />

                    {group.invitations.length > 0 && (
                      <div className="pt-2 border-t border-border space-y-2">
                        <p className="text-xs font-medium text-muted">دعوت‌نامه‌های در انتظار پاسخ</p>
                        <ul className="divide-y divide-border text-sm">
                          {group.invitations.map((inv) => (
                            <li key={inv.id} className="py-2 flex items-center justify-between">
                              <span>
                                {inv.invitee.displayName}{" "}
                                <span className="text-xs text-faint" dir="ltr">
                                  @{inv.invitee.username}
                                </span>
                              </span>
                              <CancelInviteButton id={inv.id} disabled={!canEdit} />
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {otherMembers.length > 0 && (
                      <div className="pt-3 border-t border-border">
                        <TransferOwnerForm
                          groupId={group.id}
                          candidates={otherMembers.map((m) => ({
                            userId: m.userId,
                            displayName: m.displayName,
                          }))}
                          disabled={!canEdit}
                        />
                      </div>
                    )}
                  </section>
                )}

                {isMember && (
                  <section className="surface p-4 flex flex-col gap-2">
                    <LeaveGroupButton
                      isOwner={isOwner}
                      isLastMember={bundle.members.length <= 1}
                      hasBlockingPayments={hasBlockingPayments}
                      disabled={!canEdit}
                    />
                  </section>
                )}
              </div>

              {/* Financial summary */}
              <div className="lg:col-span-5 space-y-4">
                <section className="surface p-5">
                  <h2 className="text-sm font-semibold text-ink-deep mb-2">وضعیت مالی گروه</h2>
                  <dl>
                    <LedgerRow label="بودجه تجمیعی گروه" value={toman(bundle.money.allocatedBudget)} />
                    <LedgerRow label="جمع اقلام" value={toman(bundle.money.orderSubtotal)} />
                    <LedgerRow label="مالیات (۱۰٪)" value={toman(bundle.money.orderTax)} />
                    <LedgerRow
                      label="جمع نهایی سفارش مشترک"
                      value={toman(bundle.money.orderTotal)}
                      emphasis="strong"
                    />
                    <LedgerRow label="پرداخت تأییدشده" value={toman(bundle.money.approvedCredit)} />
                    {bundle.money.outstandingPayment > 0 ? (
                      <LedgerRow
                        label="مانده قابل پرداخت"
                        value={toman(bundle.money.outstandingPayment)}
                        emphasis="accent"
                      />
                    ) : (
                      <LedgerRow
                        label="مانده بودجه"
                        value={toman(bundle.money.remainingBudget)}
                        emphasis="strong"
                      />
                    )}
                  </dl>
                </section>

                {!isMember && (
                  <ToneNotice tone="info">
                    شما عضو این گروه نیستید. برای پیوستن به این گروه از صفحه{" "}
                    <Link href="/groups" className="font-semibold underline">
                      گروه‌ها
                    </Link>{" "}
                    اقدام کنید.
                  </ToneNotice>
                )}
              </div>
            </div>
          </div>
        );
      }}
    </ParticipantFrame>
  );
}

export default function GroupDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <GroupDetailContent params={params} />
    </Suspense>
  );
}
