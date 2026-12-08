import type { Member } from "../types";

const ms = (s: string) => new Date(s).getTime();

/** A member is active at time t when joined_at <= t < left_at. */
export function isActiveAt(m: Pick<Member, "joinedAt" | "leftAt">, t: string): boolean {
  const at = ms(t);
  if (ms(m.joinedAt) > at) return false;
  if (m.leftAt && at >= ms(m.leftAt)) return false;
  return true;
}

/** Members who should be included by default in an expense at time t. */
export function defaultParticipants<T extends Pick<Member, "id" | "joinedAt" | "leftAt">>(members: T[], t: string): T[] {
  return members.filter((m) => isActiveAt(m, t));
}

export function inactiveReason(m: Pick<Member, "joinedAt" | "leftAt" | "name">, t: string): string | null {
  const at = ms(t);
  if (ms(m.joinedAt) > at) return `${m.name} joined after this expense`;
  if (m.leftAt && at >= ms(m.leftAt)) return `${m.name} had left before this expense`;
  return null;
}
