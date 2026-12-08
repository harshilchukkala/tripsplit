import { ArrowDown, ArrowUp, Pencil, Trash2 } from "lucide-react";
import type { Stop } from "@/lib/types";
import { ActionMenu, type MenuAction } from "./ActionMenu";

/** Edit / move earlier / move later / remove, as an overflow menu. Unavailable moves are left out. */
export function StopActions({
  stop,
  canMoveEarlier,
  canMoveLater,
  canRemove,
  disabled,
  onEdit,
  onMove,
  onRemove,
}: {
  stop: Stop;
  canMoveEarlier: boolean;
  canMoveLater: boolean;
  canRemove: boolean;
  disabled?: boolean;
  onEdit: () => void;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
}) {
  const actions: MenuAction[] = [{ key: "edit", label: "Edit details", icon: Pencil, onSelect: onEdit }];
  if (canMoveEarlier) actions.push({ key: "up", label: "Move earlier", icon: ArrowUp, onSelect: () => onMove(-1) });
  if (canMoveLater) actions.push({ key: "down", label: "Move later", icon: ArrowDown, onSelect: () => onMove(1) });
  if (canRemove) actions.push({ key: "remove", label: "Remove stop", icon: Trash2, onSelect: onRemove, danger: true });
  return <ActionMenu label={`Actions for ${stop.name}`} actions={actions} disabled={disabled} />;
}
