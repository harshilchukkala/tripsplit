"use client";

import { useConfirm, useToast } from "@/components/ui";
import { ApiError } from "@/lib/client/api";
import type { Member } from "@/lib/types";
import { useTripCtx } from "../ctx";

/** Mark a member as left from now (or active again), after an in-app confirmation. */
export function useSetLeft() {
  const { me, mutate } = useTripCtx();
  const toast = useToast();
  const confirm = useConfirm();
  return async function setLeft(m: Member, left: boolean) {
    const self = m.id === me.id;
    const ok = await confirm(
      left
        ? {
            title: self ? "Leave the trip?" : `Mark ${m.name} as left?`,
            message: `${self ? "You" : "They"} will not be included in expenses dated after now. Earlier expenses are not affected.`,
            confirmLabel: self ? "Leave trip" : "Mark as left",
            tone: "danger",
          }
        : {
            title: `Mark ${m.name} as active again?`,
            message: "They will be included in new expenses by default again.",
            confirmLabel: "Mark as active",
          },
    );
    if (!ok) return;
    try {
      await mutate(`/members/${m.id}`, "PATCH", { leftAt: left ? new Date().toISOString() : null });
      toast("success", left ? `${m.name} marked as left` : `${m.name} is active again`);
    } catch (e) {
      toast("error", e instanceof ApiError ? e.message : "Could not update");
    }
  };
}
