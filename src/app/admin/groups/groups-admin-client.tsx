"use client";

import { useActionState } from "react";
import {
  adminResolveMembershipAction,
  adminTransferGroupOwnerAction,
} from "@/app/actions/admin";

export function AdminTransferOwner({
  groupId,
  currentOwnerId,
  members,
}: {
  groupId: string;
  currentOwnerId: string;
  members: { userId: string; displayName: string }[];
}) {
  const [state, action, pending] = useActionState(adminTransferGroupOwnerAction, null);

  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="groupId" value={groupId} />
      <label htmlFor={`owner-${groupId}`} className="text-xs text-muted">
        مالک گروه:
      </label>
      <select
        id={`owner-${groupId}`}
        name="nextOwnerId"
        defaultValue={currentOwnerId}
        className="field-input min-h-[34px] py-1 text-xs w-auto"
      >
        {members.map((m) => (
          <option key={m.userId} value={m.userId}>
            {m.displayName}
          </option>
        ))}
      </select>
      <button type="submit" disabled={pending} className="btn-secondary btn-sm">
        تغییر مالک
      </button>
      {state && "error" in state && <span className="text-xs text-danger">{state.error}</span>}
      {state && "ok" in state && <span className="text-xs text-success">{state.message}</span>}
    </form>
  );
}

export function AdminResolveMembershipForm({
  users,
  groups,
}: {
  users: { id: string; displayName: string; currentGroup: string | null }[];
  groups: { id: string; name: string }[];
}) {
  const [state, action, pending] = useActionState(adminResolveMembershipAction, null);

  return (
    <form action={action} className="space-y-3">
      <div className="grid sm:grid-cols-3 gap-3">
        <div>
          <label htmlFor="res-user" className="block text-xs text-muted mb-1">
            شرکت‌کننده
          </label>
          <select id="res-user" name="userId" required className="field-input text-xs">
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.displayName} {u.currentGroup ? `(${u.currentGroup})` : "(فردی)"}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="res-action" className="block text-xs text-muted mb-1">
            عملیات
          </label>
          <select id="res-action" name="action" className="field-input text-xs">
            <option value="force-leave">خروج اجباری به حالت فردی</option>
            <option value="force-join">انتقال به گروه دیگر</option>
          </select>
        </div>
        <div>
          <label htmlFor="res-group" className="block text-xs text-muted mb-1">
            گروه مقصد (برای انتقال)
          </label>
          <select id="res-group" name="groupId" className="field-input text-xs">
            <option value="">—</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label htmlFor="res-reason" className="block text-xs text-muted mb-1">
          توضیح (در گزارش وقایع ثبت می‌شود)
        </label>
        <input
          id="res-reason"
          name="reason"
          type="text"
          placeholder="مثلاً هماهنگی تغییر گروه پس از ثبت پرداخت"
          className="field-input text-xs"
        />
      </div>
      {state && "error" in state && <p className="text-xs text-danger">{state.error}</p>}
      {state && "ok" in state && <p className="text-xs text-success">{state.message}</p>}
      <button type="submit" disabled={pending} className="btn-secondary btn-sm">
        {pending ? "در حال اجرا..." : "اعمال تغییر عضویت"}
      </button>
    </form>
  );
}
