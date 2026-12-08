"use client";

/**
 * Trips joined on this device, kept in localStorage. There are no accounts: a member token is the
 * credential for one person in one trip. A device can hold several identities per trip (the sample
 * trip saves all four people so roles can be tried out).
 */

export interface Identity {
  token: string;
  name: string;
  role?: string;
}

export interface TripSession {
  tripName: string;
  /** Member id of the identity currently in use. */
  active: string;
  tokens: Record<string, Identity>;
  savedAt: number;
}

const KEY = "tripsplit:sessions";

export function allSessions(): Record<string, TripSession> {
  if (typeof window === "undefined") return {};
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) || "{}");
    return parsed && typeof parsed === "object" ? (parsed as Record<string, TripSession>) : {};
  } catch {
    return {};
  }
}

function write(all: Record<string, TripSession>) {
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* storage full or blocked: the trip still works for this page view */
  }
}

/** Saved trips, most recently used first. */
export function listSessions(): [tripId: string, session: TripSession][] {
  return Object.entries(allSessions()).sort((a, b) => b[1].savedAt - a[1].savedAt);
}

export function getSession(tripId: string): TripSession | null {
  return allSessions()[tripId] ?? null;
}

/** A member token returned by create, join or claim, with what the trips list shows for it. */
export interface SavedIdentity {
  tripId: string;
  tripName: string;
  memberId: string;
  token: string;
  name: string;
  role?: string;
  /** Switch this device to the identity (default true). */
  makeActive?: boolean;
}

/** Remember a member token for a trip; by default it becomes the active identity. */
export function saveIdentity({ tripId, tripName, memberId, token, name, role, makeActive = true }: SavedIdentity) {
  const all = allSessions();
  const s = all[tripId] ?? { tripName, active: memberId, tokens: {}, savedAt: Date.now() };
  s.tokens[memberId] = { token, name, role };
  s.tripName = tripName || s.tripName;
  if (makeActive) s.active = memberId;
  s.savedAt = Date.now();
  all[tripId] = s;
  write(all);
}

/** Switch to another identity already saved for this trip. */
export function setActive(tripId: string, memberId: string) {
  const all = allSessions();
  if (all[tripId]?.tokens[memberId]) {
    all[tripId].active = memberId;
    write(all);
  }
}

/** Keep the locally cached trip name in step with the server. */
export function updateTripName(tripId: string, name: string) {
  const all = allSessions();
  if (all[tripId] && all[tripId].tripName !== name) {
    all[tripId].tripName = name;
    write(all);
  }
}

export function forgetTrip(tripId: string) {
  const all = allSessions();
  delete all[tripId];
  write(all);
}

export function activeToken(tripId: string): string | null {
  const s = getSession(tripId);
  return s ? (s.tokens[s.active]?.token ?? null) : null;
}
