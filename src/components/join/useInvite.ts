"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui";
import { api, ApiError } from "@/lib/client/api";
import { getSession, saveIdentity } from "@/lib/client/session";

/** What an invite code reveals before joining: trip basics and the names already on it. */
export interface InvitePreview {
  trip: { id: string; name: string; startDate: string; endDate: string; currency: string; status: string };
  members: { id: string; name: string; claimed: boolean }[];
}

/** Join as someone new, or take over a name the admin already added. */
export type JoinAs = { name: string } | { claimMemberId: string };

/**
 * Loads the invite behind `code` (going straight to the trip if this device already joined it)
 * and joins it. `busy` is the key of the join in progress: "new" or the claimed member's id.
 */
export function useInvite(code: string) {
  const router = useRouter();
  const toast = useToast();
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const url = `/api/join/${encodeURIComponent(code)}`;

  useEffect(() => {
    api<InvitePreview>(url)
      .then((d) => {
        if (getSession(d.trip.id)) router.replace(`/trip/${d.trip.id}`);
        else setPreview(d);
      })
      .catch((e) => setLoadError(e instanceof ApiError ? e.message : "Could not load this invite."));
  }, [url, router]);

  async function join(as: JoinAs, displayName: string) {
    if (!preview) return;
    setBusy("name" in as ? "new" : as.claimMemberId);
    try {
      const r = await api<{ tripId: string; memberId: string; token: string }>(url, { body: as });
      saveIdentity({ tripId: r.tripId, tripName: preview.trip.name, memberId: r.memberId, token: r.token, name: displayName });
      router.push(`/trip/${r.tripId}`);
    } catch (e) {
      toast("error", e instanceof ApiError ? e.message : "Could not join. Try again.");
      setBusy(null);
    }
  }

  return { preview, loadError, busy, join };
}
