"use client";

import { useActionState, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Link2, RefreshCw, Search, UserPlus } from "lucide-react";
import {
  cancelInviteAction,
  inviteUserByIdAction,
  leaveGroupAction,
  regenerateInviteCodeAction,
  transferAction,
} from "@/app/actions/participant";
import { CopyButton } from "@/components/copy-button";
import { faNum } from "@/lib/format";
import type { InvitableUserOption } from "@/server/services/groups";

function formatCode(code: string) {
  return code.length === 10 ? `${code.slice(0, 5)}-${code.slice(5)}` : code;
}

export function GroupInviteLinkBox({
  groupId,
  initialCode,
  canRegenerate,
}: {
  groupId: string;
  initialCode: string;
  canRegenerate: boolean;
}) {
  const router = useRouter();
  const [code, setCode] = useState(initialCode);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const invitePath = `/groups/join/${code}`;
  const fullUrl = origin ? `${origin}${invitePath}` : invitePath;

  function onRegenerate() {
    setError(null);
    startTransition(async () => {
      const res = await regenerateInviteCodeAction(groupId);
      if ("error" in res) setError(res.error);
      else {
        setCode(res.code);
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Link2 className="h-4 w-4 text-brand shrink-0" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-ink-deep">لینک و کد دعوت مستقیم</h2>
        </div>
        {canRegenerate && (
          <button
            type="button"
            disabled={pending}
            onClick={onRegenerate}
            className="inline-flex items-center gap-1 text-xs text-muted hover:text-ink disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${pending ? "animate-spin" : ""}`} aria-hidden="true" />
            <span>تولید کد جدید</span>
          </button>
        )}
      </div>

      <p className="text-xs text-muted">
        هر کسی که این لینک یا کد را داشته باشد می‌تواند مستقیماً وارد گروه شود (با تولید کد جدید، لینک قبلی باطل می‌شود).
      </p>

      <div className="grid sm:grid-cols-2 gap-2.5">
        <div className="flex items-center justify-between gap-2 rounded-[6px] bg-surface-subtle px-3 py-2">
          <div className="min-w-0">
            <span className="block text-[11px] text-muted">کد دعوت</span>
            <span dir="ltr" className="font-mono text-sm font-bold text-ink-deep tracking-wider">
              {formatCode(code)}
            </span>
          </div>
          <CopyButton value={formatCode(code)} label="کپی کد" />
        </div>

        <div className="flex items-center justify-between gap-2 rounded-[6px] bg-surface-subtle px-3 py-2">
          <div className="min-w-0">
            <span className="block text-[11px] text-muted">لینک دعوت</span>
            <span dir="ltr" className="block font-mono text-xs text-ink truncate">
              {invitePath}
            </span>
          </div>
          <CopyButton value={fullUrl} label="کپی لینک" />
        </div>
      </div>

      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}

export function InviteMemberDirectory({
  users,
  disabled,
}: {
  users: InvitableUserOption[];
  disabled: boolean;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [invitedIds, setInvitedIds] = useState<Set<string>>(
    () => new Set(users.filter((u) => u.alreadyInvited).map((u) => u.id)),
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^@/, "");
    return users.filter((u) => {
      if (u.inThisGroup) return false;
      if (onlyAvailable && (u.inGroup || u.attendance === "NOT_ATTENDING" || invitedIds.has(u.id))) {
        return false;
      }
      if (!q) return true;
      const hay = `${u.displayName} ${u.firstName} ${u.lastName ?? ""} ${u.username} ${u.telegramUsername ?? ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [users, query, onlyAvailable, invitedIds]);

  async function onInvite(userId: string) {
    if (disabled || busyId) return;
    setBusyId(userId);
    setFeedback(null);
    const res = await inviteUserByIdAction(userId);
    setBusyId(null);
    if ("error" in res) {
      setFeedback({ tone: "err", text: res.error });
    } else {
      setInvitedIds((prev) => new Set(prev).add(userId));
      setFeedback({ tone: "ok", text: res.message });
      router.refresh();
    }
  }

  return (
    <div className="space-y-3" aria-labelledby="invite-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="invite-heading" className="text-sm font-semibold text-ink-deep">
          جست‌وجو و دعوت اعضا ({faNum(filtered.length)} نفر)
        </h2>
        <label className="inline-flex items-center gap-1.5 text-xs text-muted cursor-pointer">
          <input
            type="checkbox"
            checked={onlyAvailable}
            onChange={(e) => setOnlyAvailable(e.target.checked)}
            className="accent-brand"
          />
          <span>فقط افراد قابل دعوت</span>
        </label>
      </div>

      <search>
        <label htmlFor="member-search" className="sr-only">
          جست‌وجوی کاربران
        </label>
        <div className="relative">
          <Search
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-faint"
            aria-hidden="true"
          />
          <input
            id="member-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جست‌وجو با نام، نام کاربری یا آیدی تلگرام..."
            className="field-input ps-10 text-sm"
          />
        </div>
      </search>

      {feedback && (
        <p
          role={feedback.tone === "err" ? "alert" : "status"}
          className={`text-xs ${feedback.tone === "err" ? "text-danger" : "text-success"}`}
        >
          {feedback.text}
        </p>
      )}

      <div className="max-h-72 overflow-y-auto rounded-[6px] border border-border divide-y divide-border bg-surface">
        {filtered.length === 0 ? (
          <p className="px-4 py-6 text-center text-xs text-muted">
            کاربری مطابق جست‌وجوی شما پیدا نشد.
          </p>
        ) : (
          filtered.map((u) => {
            const isInvited = invitedIds.has(u.id);
            const isNotAttending = u.attendance === "NOT_ATTENDING";
            const canInvite = !disabled && !u.inGroup && !isNotAttending && !isInvited;
            const isBusy = busyId === u.id;

            return (
              <div
                key={u.id}
                className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-medium text-ink-deep truncate">{u.displayName}</p>
                  <p className="text-[11px] text-faint font-mono truncate" dir="ltr">
                    {u.username}
                    {u.telegramUsername ? ` · @${u.telegramUsername}` : ""}
                  </p>
                </div>

                <div className="shrink-0">
                  {isInvited ? (
                    <span className="text-xs font-medium text-warning">دعوت ارسال شده</span>
                  ) : u.inGroup ? (
                    <span className="text-xs text-faint">عضو گروه دیگر</span>
                  ) : isNotAttending ? (
                    <span className="text-xs text-faint">عدم حضور</span>
                  ) : (
                    <button
                      type="button"
                      disabled={!canInvite || isBusy}
                      onClick={() => onInvite(u.id)}
                      className="btn-secondary btn-sm"
                    >
                      <UserPlus className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                      <span>{isBusy ? "..." : "دعوت"}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export function CancelInviteButton({ id, disabled }: { id: string; disabled: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={disabled || pending}
      onClick={() => {
        startTransition(async () => {
          await cancelInviteAction(id);
          router.refresh();
        });
      }}
      className="text-xs font-medium text-danger hover:underline disabled:opacity-50"
    >
      {pending ? "..." : "لغو دعوت"}
    </button>
  );
}

export function TransferOwnerForm({
  groupId,
  candidates,
  disabled,
}: {
  groupId: string;
  candidates: { userId: string; displayName: string }[];
  disabled: boolean;
}) {
  const [state, action, pending] = useActionState(transferAction, null);

  if (candidates.length === 0) return null;

  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="groupId" value={groupId} />
      <label htmlFor="nextOwnerId" className="text-xs text-muted">
        انتقال مالکیت به:
      </label>
      <select
        id="nextOwnerId"
        name="nextOwnerId"
        disabled={disabled || pending}
        className="field-input w-auto min-w-[160px] text-sm"
      >
        {candidates.map((c) => (
          <option key={c.userId} value={c.userId}>
            {c.displayName}
          </option>
        ))}
      </select>
      <button type="submit" disabled={disabled || pending} className="btn-secondary btn-sm">
        انتقال
      </button>
      {state && "error" in state && <span className="text-xs text-danger">{state.error}</span>}
      {state && "ok" in state && <span className="text-xs text-success">{state.message}</span>}
    </form>
  );
}

export function LeaveGroupButton({
  isOwner,
  isLastMember,
  hasBlockingPayments,
  disabled,
}: {
  isOwner: boolean;
  isLastMember: boolean;
  hasBlockingPayments: boolean;
  disabled: boolean;
}) {
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  if (hasBlockingPayments) {
    return (
      <p className="text-xs text-warning">
        به دلیل وجود پرداخت در انتظار یا تأییدشده روی سفارش این گروه، خروج از گروه باید توسط برگزارکننده انجام شود.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {!confirmOpen ? (
        <button
          type="button"
          disabled={disabled}
          onClick={() => setConfirmOpen(true)}
          className="btn-danger btn-sm"
        >
          خروج از گروه
        </button>
      ) : (
        <div className="rounded-[6px] border border-danger-border bg-danger-soft p-3 text-xs space-y-2 text-danger">
          <p>
            با خروج از گروه، بودجه شما از گروه جدا می‌شود و سفارش مشترک برای بررسی مجدد باز می‌شود.
            {isLastMember
              ? " چون آخرین عضو هستید، گروه بایگانی می‌شود."
              : isOwner
                ? " مالکیت گروه به عضو بعدی منتقل می‌شود."
                : ""}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setError(null);
                startTransition(async () => {
                  const res = await leaveGroupAction();
                  if ("error" in res) setError(res.error);
                  else {
                    router.push("/groups");
                    router.refresh();
                  }
                });
              }}
              className="btn-danger btn-sm font-semibold"
            >
              {pending ? "در حال خروج..." : "بله، خارج می‌شوم"}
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
