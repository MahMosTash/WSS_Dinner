"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  createGroupAction,
  joinByInviteCodeAction,
  joinGroupAction,
  respondInviteAction,
} from "@/app/actions/participant";
import { faNum } from "@/lib/format";

export function CreateGroupForm({
  disabled,
  hasIndividualItems,
}: {
  disabled: boolean;
  hasIndividualItems: boolean;
}) {
  const [state, action, pending] = useActionState(createGroupAction, null);

  return (
    <form action={action} className="space-y-4" aria-labelledby="create-group-heading">
      <div>
        <label htmlFor="group-name" className="block text-sm font-medium text-ink mb-1.5">
          نام گروه
        </label>
        <input
          id="group-name"
          name="name"
          type="text"
          required
          minLength={2}
          maxLength={40}
          disabled={disabled}
          className="field-input"
          placeholder="مثلاً تیم فنی یا میز ۴"
        />
      </div>

      <div>
        <label htmlFor="group-desc" className="block text-sm font-medium text-ink mb-1.5">
          توضیح کوتاه (اختیاری)
        </label>
        <input
          id="group-desc"
          name="description"
          type="text"
          maxLength={200}
          disabled={disabled}
          className="field-input"
          placeholder="مثلاً سفارش پیتزا خانواده مشترک"
        />
      </div>

      <fieldset className="space-y-2" disabled={disabled}>
        <legend className="text-sm font-medium text-ink">نوع دسترسی گروه</legend>
        <div className="grid sm:grid-cols-2 gap-2">
          <label className="flex items-start gap-2.5 rounded-[6px] border border-border bg-surface px-3.5 py-2.5 cursor-pointer has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
            <input type="radio" name="visibility" value="PRIVATE" defaultChecked className="mt-1 accent-brand" />
            <span>
              <span className="block text-sm font-medium text-ink-deep">خصوصی (فقط با دعوت)</span>
              <span className="block text-xs text-muted">فقط افرادی که دعوت می‌کنید می‌بینند و عضو می‌شوند.</span>
            </span>
          </label>
          <label className="flex items-start gap-2.5 rounded-[6px] border border-border bg-surface px-3.5 py-2.5 cursor-pointer has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
            <input type="radio" name="visibility" value="PUBLIC" className="mt-1 accent-brand" />
            <span>
              <span className="block text-sm font-medium text-ink-deep">عمومی (قابل عضویت مستقیم)</span>
              <span className="block text-xs text-muted">در فهرست گروه‌ها نمایش داده می‌شود و بقیه می‌توانند بپیوندند.</span>
            </span>
          </label>
        </div>
      </fieldset>

      {hasIndividualItems && (
        <p className="rounded-[6px] border border-warning-border bg-warning-soft px-3.5 py-2 text-xs text-warning">
          اقلام سفارش فردی فعلی شما به صورت خودکار به سفارش گروه جدید منتقل می‌شود.
        </p>
      )}

      {state?.error && (
        <p role="alert" className="rounded-[6px] border border-danger-border bg-danger-soft px-3.5 py-2 text-sm text-danger">
          {state.error}
        </p>
      )}

      <button type="submit" disabled={disabled || pending} className="btn-primary">
        {pending ? "در حال ساخت گروه..." : "ساخت گروه"}
      </button>
    </form>
  );
}

export function JoinPublicGroupButton({
  groupId,
  groupName,
  hasIndividualItems,
  disabled,
}: {
  groupId: string;
  groupName: string;
  hasIndividualItems: boolean;
  disabled: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function doJoin(confirmMerge: boolean) {
    setError(null);
    startTransition(async () => {
      const res = await joinGroupAction(groupId, confirmMerge);
      if ("error" in res) {
        setError(res.error);
      } else {
        router.push(`/groups/${groupId}`);
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-2">
      {!confirmOpen ? (
        <button
          type="button"
          disabled={disabled || pending}
          onClick={() => setConfirmOpen(true)}
          className="btn-secondary btn-sm"
        >
          عضویت در گروه
        </button>
      ) : (
        <div className="rounded-[6px] border border-brand-border bg-brand-soft p-3 text-xs space-y-2">
          <p className="text-ink">
            با عضویت در گروه «{groupName}»، بودجه شما با اعضای گروه تجمیع می‌شود.
            {hasIndividualItems && " اقلام سفارش فردی فعلی شما نیز با سفارش مشترک گروه ادغام می‌شود."}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={() => doJoin(true)}
              className="btn-primary btn-sm"
            >
              {pending ? "در حال عضویت..." : "تأیید و عضویت"}
            </button>
            <button
              type="button"
              onClick={() => setConfirmOpen(false)}
              className="btn-secondary btn-sm"
            >
              انصراف
            </button>
          </div>
        </div>
      )}
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}

export function InvitationCard({
  id,
  groupName,
  inviterName,
  memberCount,
  hasIndividualItems,
  disabled,
}: {
  id: string;
  groupName: string;
  inviterName: string;
  memberCount: number;
  hasIndividualItems: boolean;
  disabled: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function respond(accept: boolean) {
    setError(null);
    startTransition(async () => {
      const res = await respondInviteAction(id, accept, hasIndividualItems);
      if ("error" in res) setError(res.error);
      router.refresh();
    });
  }

  return (
    <div className="px-4 py-3.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-ink-deep">دعوت به گروه «{groupName}»</p>
          <p className="text-xs text-muted">
            دعوت از طرف {inviterName} · {faNum(memberCount)} عضو فعلی
          </p>
          {hasIndividualItems && (
            <p className="text-[11px] text-warning mt-1">
              با پذیرش این دعوت، اقلام سفارش فردی شما با سفارش گروه ادغام می‌شود.
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={disabled || pending}
            onClick={() => respond(true)}
            className="btn-primary btn-sm"
          >
            پذیرش
          </button>
          <button
            type="button"
            disabled={disabled || pending}
            onClick={() => respond(false)}
            className="btn-secondary btn-sm"
          >
            رد
          </button>
        </div>
      </div>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}

export function JoinByCodeForm({
  disabled,
  hasIndividualItems,
}: {
  disabled: boolean;
  hasIndividualItems: boolean;
}) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!code.trim()) return;
    setError(null);
    startTransition(async () => {
      const res = await joinByInviteCodeAction(code, true);
      if ("error" in res) {
        setError(res.error);
      } else {
        router.push(`/groups/${res.groupId}`);
        router.refresh();
      }
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3" aria-labelledby="join-code-heading">
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="flex-1">
          <label htmlFor="invite-code-input" className="sr-only">
            کد یا لینک دعوت گروه
          </label>
          <input
            id="invite-code-input"
            name="code"
            type="text"
            dir="ltr"
            required
            disabled={disabled || pending}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="مثلاً ABCDE-12345 یا لینک دعوت گروه"
            className="field-input text-left font-mono text-sm"
          />
        </div>
        <button type="submit" disabled={disabled || pending} className="btn-primary shrink-0">
          {pending ? "در حال بررسی..." : "ورود به گروه"}
        </button>
      </div>
      {hasIndividualItems && (
        <p className="text-xs text-warning">
          در صورت عضویت، اقلام سفارش فردی فعلی شما به صورت خودکار با سفارش گروه ادغام می‌شود.
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </form>
  );
}
