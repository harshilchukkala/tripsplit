"use client";

export interface TripSession {
  tripName: string;
  active: string; // member id
  tokens: Record<string, { token: string; name: string; role?: string }>;
  savedAt: number;
}

const KEY = "tripsplit:sessions";

export function allSessions(): Record<string, TripSession> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}");
  } catch {
    return {};
  }
}

function write(all: Record<string, TripSession>) {
  localStorage.setItem(KEY, JSON.stringify(all));
}

export function getSession(tripId: string): TripSession | null {
  return allSessions()[tripId] ?? null;
}

export function saveIdentity(tripId: string, tripName: string, memberId: string, token: string, name: string, role?: string, makeActive = true) {
  const all = allSessions();
  const s = all[tripId] ?? { tripName, active: memberId, tokens: {}, savedAt: Date.now() };
  s.tokens[memberId] = { token, name, role };
  s.tripName = tripName || s.tripName;
  if (makeActive) s.active = memberId;
  s.savedAt = Date.now();
  all[tripId] = s;
  write(all);
}

export function setActive(tripId: string, memberId: string) {
  const all = allSessions();
  if (all[tripId]?.tokens[memberId]) {
    all[tripId].active = memberId;
    write(all);
  }
}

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
  return s ? s.tokens[s.active]?.token ?? null : null;
}
