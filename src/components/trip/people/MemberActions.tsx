"use client";

import { DoorOpen, Pencil, Undo2 } from "lucide-react";
import { Button } from "@/components/ui";
import type { Member } from "@/lib/types";

/** Footer of the member sheet: edit (or rename, for yourself) and mark as left / active again. */
export function MemberActions({
  member,
  self,
  isAdmin,
  onEdit,
  onSetLeft,
}: {
  member: Member;
  self: boolean;
  isAdmin: boolean;
  onEdit: () => void;
  onSetLeft: (left: boolean) => void;
}) {
  const hasLeft = !!member.leftAt;
  const LeaveIcon = hasLeft ? Undo2 : DoorOpen;
  const leaveLabel = hasLeft ? "Mark as active again" : self ? "Leave the trip" : "Mark as left";
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={onEdit}>
        <Pencil className="size-4" strokeWidth={1.5} aria-hidden /> {self && !isAdmin ? "Rename" : "Edit"}
      </Button>
      <Button variant="outline" onClick={() => onSetLeft(!hasLeft)}>
        <LeaveIcon className="size-4" strokeWidth={1.5} aria-hidden />
        {leaveLabel}
      </Button>
    </div>
  );
}
