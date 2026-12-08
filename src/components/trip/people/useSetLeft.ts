"use client";

import { useToast } from "@/components/ui";
import { ApiError } from "@/lib/client/api";
import type { Member } from "@/lib/types";
import { useTripCtx } from "../ctx";

/** Mark a member as left from now (or active again), after a confirmation. */
export function useSetLeft() {
  const { me, mutate } = useTripCtx();
  const toast = useToast();
  return async function setLeft(m: Member, left: boolean) {
    const self = m.id === me.id;
    const question = left
      ? `${self ? "Leave the trip" : `Mark ${m.name} as left`} from now? ${self ? "You" : "They"} will not be included in expenses after this.`
      : `Mark ${m.name} as active again?`;
    if (!window.confirm(question)) return;
    try {
      await mutate(`/members/${m.id}`, "PATCH", { leftAt: left ? new Date().toISOString() : null });
      toast("success", left ? `${m.name} marked as left` : `${m.name} is active again`);
    } catch (e) {
      toast("error", e instanceof ApiError ? e.message : "Could not update");
    }
  };
}
