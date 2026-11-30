"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { joinByInviteCodeAction } from "@/app/actions/participant";

export function JoinByLinkClient({
  inviteCode,
  groupName,
  hasIndividualItems,
  disabled,
  disabledReason,
}: {
  inviteCode: string;
  groupName: string;
  hasIndividualItems: boolean;
  disabled: boolean;
  disabledReason: string | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function onJoin() {
    setError(null);
    startTransition(async () => {
      const res = await joinByInviteCodeAction(inviteCode, true);
      if ("error" in res) {
        setError(res.error);
      } else {
        router.push(`/groups/${res.groupId}`);
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted leading-relaxed">
        با عضویت در گروه «{groupName}»، بودجه شما با سایر اعضای حاضر در این گروه تجمیع می‌شود.
        {hasIndividualItems &&
          " اقلام سفارش فردی فعلی شما نیز به صورت خودکار با سفارش مشترک گروه ادغام خواهد شد."}
      </p>

      {error && (
        <p role="alert" className="rounded-[6px] border border-danger-border bg-danger-soft px-3.5 py-2 text-xs text-danger">
          {error}
        </p>
      )}

      {disabledReason && <p className="text-xs text-warning">{disabledReason}</p>}

      <button
        type="button"
        disabled={disabled || pending}
        onClick={onJoin}
        className="btn-primary w-full"
      >
        {pending ? "در حال عضویت..." : "تأیید و پیوستن به گروه"}
      </button>
    </div>
  );
}
