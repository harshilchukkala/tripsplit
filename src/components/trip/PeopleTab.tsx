"use client";

import { useState } from "react";
import { DoorOpen, Pencil, Shield, UserPlus, Undo2 } from "lucide-react";
import { Avatar, Badge, Button, Card, Field, Input, SectionTitle, Select, Sheet, useToast } from "@/components/ui";
import { ApiError } from "@/lib/client/api";
import { computeBalances } from "@/lib/money/balances";
import { fmtDateTime, toZonedParts, zonedTime } from "@/lib/time";
import type { Member } from "@/lib/types";
import { useTripCtx } from "./ctx";

const toLocal = (iso: string | null, tz: string) => {
  if (!iso) return "";
  const p = toZonedParts(iso, tz);
  return `${p.date}T${p.time}`;
};
const fromLocal = (v: string, tz: string) => (v ? zonedTime(v.slice(0, 10), v.slice(11, 16), tz) : null);

export function PeopleTab({ onInvite }: { onInvite: () => void }) {
  const { state, me, isAdmin, closed, mutate, money } = useTripCtx();
  const toast = useToast();
  const { trip, members } = state;
  const [edit, setEdit] = useState<Member | "new" | null>(null);
  const balances = computeBalances(members, state.expenses, state.payments);

  async function setLeft(m: Member, left: boolean) {
    const msg = left ? `${m.id === me.id ? "Leave the trip" : `Mark ${m.name} as left`} from now? They will not be included in expenses after this.` : `Mark ${m.name} as active again?`;
    if (!confirm(msg)) return;
    try {
      await mutate(`/members/${m.id}`, "PATCH", { leftAt: left ? new Date().toISOString() : null });
      toast("success", left ? `${m.name} marked as left` : `${m.name} is active again`);
    } catch (e) {
      toast("error", e instanceof ApiError ? e.message : "Could not update");
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Card className="p-4">
        <SectionTitle
          action={
            <div className="flex gap-2">
              {isAdmin && !closed && (
                <Button size="sm" variant="secondary" onClick={() => setEdit("new")}>
                  <UserPlus className="size-4" /> Add person
                </Button>
              )}
              <Button size="sm" onClick={onInvite}>
                Invite link
              </Button>
            </div>
          }
        >
          {members.length} people
        </SectionTitle>
        <div className="divide-y divide-slate-100">
          {members.map((m) => {
            const b = balances.find((x) => x.memberId === m.id);
            return (
              <div key={m.id} className="flex flex-wrap items-center gap-3 py-3">
                <Avatar name={m.name} color={m.color} size={40} faded={!!m.leftAt} />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-1.5 font-medium">
                    {m.name}
                    {m.id === me.id && <span className="text-sm font-normal text-slate-400">(you)</span>}
                    {m.role === "admin" && (
                      <Badge tone="brand">
                        <Shield className="size-3" /> Admin
                      </Badge>
                    )}
                    {!m.claimed && <Badge>Not joined on a device yet</Badge>}
                    {m.leftAt && <Badge tone="slate">Left</Badge>}
                  </p>
                  <p className="text-xs text-slate-500">
                    Joined {fmtDateTime(m.joinedAt, trip.timezone)}
                    {m.leftAt && ` · left ${fmtDateTime(m.leftAt, trip.timezone)}`}
                    {b && ` · share so far ${money(b.consumed)}`}
                  </p>
                </div>
                {!closed && (
                  <div className="flex gap-1">
                    {(isAdmin || m.id === me.id) && (
                      <Button size="sm" variant="ghost" onClick={() => setLeft(m, !m.leftAt)}>
                        {m.leftAt ? <Undo2 className="size-4" /> : <DoorOpen className="size-4" />}
                        {m.leftAt ? "Rejoin" : m.id === me.id ? "Leave" : "Mark left"}
                      </Button>
                    )}
                    {(isAdmin || m.id === me.id) && (
                      <Button size="sm" variant="ghost" onClick={() => setEdit(m)} aria-label={`Edit ${m.name}`}>
                        <Pencil className="size-4" />
                      </Button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Card>
      <Card className="p-4 text-sm text-slate-600">
        <p className="font-semibold text-ink">How joining and leaving affects costs</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Someone who joins on Day 3 is only included by default in expenses dated on or after their join time.</li>
          <li>Someone marked as left is not included in expenses dated after they left.</li>
          <li>A Trip Admin can still include them explicitly in a specific expense, and can correct join or leave times here.</li>
        </ul>
      </Card>
      {edit && <MemberSheet member={edit === "new" ? null : edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function MemberSheet({ member, onClose }: { member: Member | null; onClose: () => void }) {
  const { state, isAdmin, mutate } = useTripCtx();
  const toast = useToast();
  const tz = state.trip.timezone;
  const [name, setName] = useState(member?.name ?? "");
  const [role, setRole] = useState(member?.role ?? "member");
  const [joined, setJoined] = useState(toLocal(member?.joinedAt ?? new Date().toISOString(), tz));
  const [left, setLeft] = useState(toLocal(member?.leftAt ?? null, tz));
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!name.trim()) return toast("error", "Name is required");
    setBusy(true);
    try {
      if (member) {
        const body: Record<string, unknown> = { name: name.trim() };
        if (isAdmin) Object.assign(body, { role, joinedAt: fromLocal(joined, tz), leftAt: fromLocal(left, tz) });
        await mutate(`/members/${member.id}`, "PATCH", body);
      } else {
        await mutate("/members", "POST", { name: name.trim(), joinedAt: fromLocal(joined, tz) ?? undefined, leftAt: fromLocal(left, tz) });
      }
      toast("success", member ? "Saved" : `${name.trim()} added. They can claim their name from the invite link.`);
      onClose();
    } catch (e) {
      toast("error", e instanceof ApiError ? e.message : "Could not save");
      setBusy(false);
    }
  }

  async function remove() {
    if (!member || !confirm(`Remove ${member.name} from the trip?`)) return;
    try {
      await mutate(`/members/${member.id}`, "DELETE");
      toast("success", `${member.name} removed`);
      onClose();
    } catch (e) {
      toast("error", e instanceof ApiError ? e.message : "Could not remove");
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={member ? `Edit ${member.name}` : "Add a person"}
      footer={
        <div className="flex gap-2">
          {member && isAdmin && member.id !== state.me?.id && (
            <Button variant="ghost" className="text-rose-600" onClick={remove}>
              Remove
            </Button>
          )}
          <Button size="lg" className="ml-auto" onClick={save} loading={busy}>
            Save
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Field label="Name">
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus />
        </Field>
        {isAdmin && (
          <>
            {member && (
              <Field label="Role">
                <Select value={role} onChange={(e) => setRole(e.target.value as Member["role"])}>
                  <option value="member">Member</option>
                  <option value="admin">Trip Admin (manages people and settings)</option>
                </Select>
              </Field>
            )}
            <Field label="Joined at" hint="Expenses before this time will not include them by default.">
              <Input type="datetime-local" value={joined} onChange={(e) => setJoined(e.target.value)} />
            </Field>
            <Field label="Left at (optional)" hint="Leave empty if they are still on the trip.">
              <Input type="datetime-local" value={left} onChange={(e) => setLeft(e.target.value)} />
            </Field>
          </>
        )}
      </div>
    </Sheet>
  );
}
