import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft, Globe, Lock } from "lucide-react";
import { ParticipantFrame } from "@/components/participant-frame";
import { PageSkeleton, ToneNotice } from "@/components/ui";
import { listPublicGroups, myGroupState } from "@/server/services/groups";
import { getParticipation } from "@/server/services/participation";
import { getSettings } from "@/server/gate";
import { participantMutationsAllowed } from "@/lib/domain/deadline";
import { faNum } from "@/lib/format";
import {
  CreateGroupForm,
  InvitationCard,
  JoinByCodeForm,
  JoinPublicGroupButton,
} from "./groups-client";

async function GroupsContent() {
  return (
    <ParticipantFrame>
      {async (user) => {
        const [groupState, publicGroups, participation, settings] = await Promise.all([
          myGroupState(user),
          listPublicGroups(user),
          getParticipation(user.id),
          getSettings(),
        ]);

        const canEdit = participantMutationsAllowed({
          now: new Date(),
          deadline: settings.orderingDeadlineAt,
          orderingOpen: settings.orderingOpen,
          isAdmin: user.role === "ADMIN",
        });
        const inGroup = groupState.current.kind === "GROUP";
        const cannotFormGroup =
          !canEdit ||
          inGroup ||
          participation.attendance === "NOT_ATTENDING" ||
          groupState.hasIndividualBlockingPayments;

        return (
          <div className="space-y-7">
            <header className="pb-4 border-b border-border flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-ink-deep">گروه‌بندی شام</h1>
                <p className="mt-0.5 text-xs text-muted">
                  بودجه اعضای حاضر در هر گروه تجمیع می‌شود تا بتوانید پیتزا خانواده یا سفارش مشترک ثبت کنید.
                  {settings.groupSizeLimit
                    ? ` سقف ظرفیت هر گروه: ${faNum(settings.groupSizeLimit)} نفر.`
                    : ""}
                </p>
              </div>
              {inGroup && groupState.current.groupId && (
                <Link href={`/groups/${groupState.current.groupId}`} className="btn-primary btn-sm">
                  <span>ورود به گروه «{groupState.current.groupName}»</span>
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              )}
            </header>

            {groupState.hasIndividualBlockingPayments && !inGroup && (
              <ToneNotice tone="warning" title="تغییر گروه قفل است">
                برای سفارش فردی شما پرداخت در انتظار یا تأییدشده ثبت شده است. برای پیوستن به گروه با برگزارکننده هماهنگ کنید.
              </ToneNotice>
            )}

            {participation.attendance === "NOT_ATTENDING" && (
              <ToneNotice tone="info" title="عدم حضور ثبت شده است">
                افرادی که در شام شرکت نمی‌کنند نمی‌توانند عضو گروه شوند یا بودجه خود را به گروهی منتقل کنند.
              </ToneNotice>
            )}

            {/* Pending invitations */}
            {groupState.invitations.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="text-sm font-semibold text-ink-deep">دعوت‌نامه‌های دریافتی</h2>
                <div className="surface divide-y divide-border">
                  {groupState.invitations.map((inv) => (
                    <InvitationCard
                      key={inv.id}
                      id={inv.id}
                      groupName={inv.group.name}
                      inviterName={inv.inviter.displayName}
                      memberCount={inv.group.memberships.length}
                      hasIndividualItems={groupState.hasIndividualItems}
                      disabled={!canEdit || inGroup || groupState.hasIndividualBlockingPayments}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* Join with invite code or link */}
            {!inGroup && (
              <section className="surface p-5 space-y-3">
                <div>
                  <h2 id="join-code-heading" className="text-base font-semibold text-ink-deep">
                    عضویت با کد یا لینک دعوت
                  </h2>
                  <p className="text-xs text-muted mt-0.5">
                    اگر دوستانتان کد یا لینک دعوت گروه خصوصی یا عمومی را برای شما فرستاده‌اند، اینجا وارد کنید.
                  </p>
                </div>
                <JoinByCodeForm
                  disabled={cannotFormGroup}
                  hasIndividualItems={groupState.hasIndividualItems}
                />
              </section>
            )}

            {/* Create new group */}
            {!inGroup && (
              <section className="surface p-5 space-y-4">
                <div>
                  <h2 id="create-group-heading" className="text-base font-semibold text-ink-deep">
                    ساخت گروه جدید
                  </h2>
                  <p className="text-xs text-muted mt-0.5">
                    شما مالک گروه می‌شوید و می‌توانید دوستانتان را دعوت کنید و سفارش مشترک را نهایی کنید.
                  </p>
                </div>
                <CreateGroupForm
                  disabled={cannotFormGroup}
                  hasIndividualItems={groupState.hasIndividualItems}
                />
              </section>
            )}

            {/* Discoverable public groups */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-ink-deep">گروه‌های عمومی</h2>
                <span className="text-xs text-faint">گروه‌های خصوصی در این فهرست نمایش داده نمی‌شوند.</span>
              </div>

              {publicGroups.length === 0 ? (
                <div className="surface px-5 py-7 text-center text-sm text-muted">
                  در حال حاضر گروه عمومی ثبت نشده است.
                </div>
              ) : (
                <div className="surface divide-y divide-border">
                  {publicGroups.map((g) => {
                    const isFull = Boolean(g.capacity && g.memberCount >= g.capacity);
                    return (
                      <div
                        key={g.id}
                        className="px-4 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <Globe className="h-3.5 w-3.5 text-muted shrink-0" aria-hidden="true" />
                            <Link
                              href={`/groups/${g.id}`}
                              className="text-sm font-semibold text-ink-deep hover:text-brand hover:underline"
                            >
                              {g.name}
                            </Link>
                            <span className="text-xs text-muted tabular-nums">
                              ({faNum(g.memberCount)}
                              {g.capacity ? ` از ${faNum(g.capacity)}` : ""} عضو)
                            </span>
                          </div>
                          {g.description && (
                            <p className="text-xs text-muted">{g.description}</p>
                          )}
                          <p className="text-xs text-faint">
                            اعضا: {g.memberships.map((m) => m.user.displayName).join("، ")}
                          </p>
                        </div>

                        <div className="shrink-0">
                          {g.isMember ? (
                            <Link href={`/groups/${g.id}`} className="btn-secondary btn-sm">
                              مشاهده گروه شما
                            </Link>
                          ) : isFull ? (
                            <span className="inline-flex items-center gap-1 text-xs text-muted">
                              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                              ظرفیت تکمیل
                            </span>
                          ) : (
                            <JoinPublicGroupButton
                              groupId={g.id}
                              groupName={g.name}
                              hasIndividualItems={groupState.hasIndividualItems}
                              disabled={cannotFormGroup}
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        );
      }}
    </ParticipantFrame>
  );
}

export default function GroupsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <GroupsContent />
    </Suspense>
  );
}
