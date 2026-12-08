"use client";

import { useState } from "react";
import { Button, Field, Input, Select, Sheet, useConfirm, useToast } from "@/components/ui";
import { ApiError } from "@/lib/client/api";
import { fromLocalInput, toLocalInput } from "@/lib/time";
import type { Member } from "@/lib/types";
import { useTripCtx } from "../ctx";

type Errors = Partial<Record<"name" | "left", string>>;

/** Add a person (admin) or edit one: everyone can rename themselves; admins also set role and join/leave times. */
export function MemberSheet({ member, onClose }: { member: Member | null; onClose: () => void }) {
  const { state, me, isAdmin, mutate } = useTripCtx();
  const toast = useToast();
  const confirm = useConfirm();
  const tz = state.trip.timezone;
  const [name, setName] = useState(member?.name ?? "");
  const [role, setRole] = useState<Member["role"]>(member?.role ?? "member");
  const [joined, setJoined] = useState(() => toLocalInput(member?.joinedAt ?? new Date().toISOString(), tz));
  const [left, setLeft] = useState(toLocalInput(member?.leftAt ?? null, tz));
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);

  async function save() {
    const joinedAt = fromLocalInput(joined, tz);
    const leftAt = fromLocalInput(left, tz);
    const e: Errors = {};
    if (!name.trim()) e.name = "Name is required.";
    if (joinedAt && leftAt && Date.parse(leftAt) < Date.parse(joinedAt)) e.left = "Leaving time is before the join time.";
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      if (member) {
        const body: Record<string, unknown> = { name: name.trim() };
        if (isAdmin) Object.assign(body, { role, joinedAt, leftAt });
        await mutate(`/members/${member.id}`, "PATCH", body);
      } else {
        await mutate("/members", "POST", { name: name.trim(), joinedAt: joinedAt ?? undefined, leftAt });
      }
      toast("success", member ? "Saved" : `${name.trim()} added. They can claim their name from the invite link.`);
      onClose();
    } catch (err) {
      toast("error", err instanceof ApiError ? err.message : "Could not save");
      setBusy(false);
    }
  }

  async function remove() {
    if (!member) return;
    const ok = await confirm({
      title: `Remove ${member.name}?`,
      message: "They are taken off the trip. This only works for people with no expenses or payments.",
      confirmLabel: "Remove",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await mutate(`/members/${member.id}`, "DELETE");
      toast("success", `${member.name} removed`);
      onClose();
    } catch (err) {
      toast("error", err instanceof ApiError ? err.message : "Could not remove");
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={member ? `Edit ${member.name}` : "Add a person"}
      footer={
        <div className="flex gap-2">
          {member && isAdmin && member.id !== me.id && (
            <Button variant="danger" onClick={remove}>
              Remove from trip
            </Button>
          )}
          <Button className="ml-auto" onClick={save} loading={busy}>
            Save
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        <Field label="Name" error={errors.name}>
          {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus />}
        </Field>
        {isAdmin && (
          <>
            {member && (
              <Field label="Role">
                {(p) => (
                  <Select {...p} value={role} onChange={(e) => setRole(e.target.value as Member["role"])}>
                    <option value="member">Member</option>
                    <option value="admin">Trip Admin (manages people and settings)</option>
                  </Select>
                )}
              </Field>
            )}
            <Field label="Joined at" hint="Expenses before this time will not include them by default.">
              {(p) => <Input {...p} type="datetime-local" value={joined} onChange={(e) => setJoined(e.target.value)} />}
            </Field>
            <Field label="Left at (optional)" error={errors.left} hint="Leave empty if they are still on the trip.">
              {(p) => <Input {...p} type="datetime-local" value={left} onChange={(e) => setLeft(e.target.value)} />}
            </Field>
          </>
        )}
      </div>
    </Sheet>
  );
}
