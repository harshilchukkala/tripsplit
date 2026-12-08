"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { ArrowDown, ArrowUp, Clock, Lightbulb, Map as MapIcon, MoreHorizontal, Pencil, Plus, Trash2, Utensils, Landmark, Loader2, RefreshCw, Receipt } from "lucide-react";
import { Badge, Button, Card, Select, Skeleton, cx, useToast } from "@/components/ui";
import { ApiError, api } from "@/lib/client/api";
import { activeToken } from "@/lib/client/session";
import { estimateLeg } from "@/lib/geo";
import { fmtDateTime, fmtDuration } from "@/lib/time";
import { TRAVEL_MODES, type Stop, type TravelMode } from "@/lib/types";
import { MODE_META, useTripCtx } from "./ctx";
import { StopSheet } from "./StopSheet";

const RouteMap = dynamic(() => import("./RouteMap"), { ssr: false, loading: () => <Skeleton className="h-full w-full" /> });

interface Suggestions {
  source: "gemini" | "guide";
  summary: string;
  places: string[];
  food: string[];
  tips: string[];
  stayHint?: string;
}

export function RouteTab() {
  const { state, mutate, closed, money, openExpense } = useTripCtx();
  const toast = useToast();
  const { stops, legs, trip, expenses } = state;
  const [sheet, setSheet] = useState<{ stop: Stop | null; after?: string | null; label?: string } | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [ideas, setIdeas] = useState<Record<string, Suggestions | "loading" | { error: string }>>({});
  const [showMap, setShowMap] = useState(true);

  const legOf = (a: string, b: string) => legs.find((l) => l.fromStopId === a && l.toStopId === b);
  const located = stops.filter((s) => s.lat != null).length;

  async function run(key: string, fn: () => Promise<unknown>, ok?: string) {
    setBusy(key);
    try {
      await fn();
      if (ok) toast("success", ok);
    } catch (e) {
      toast("error", e instanceof ApiError ? e.message : "Something went wrong");
    } finally {
      setBusy(null);
    }
  }

  const move = (i: number, dir: -1 | 1) => {
    const s = stops[i];
    const after = dir === -1 ? (i >= 2 ? stops[i - 2].id : null) : stops[i + 1].id;
    run(`move-${s.id}`, () => mutate(`/stops/${s.id}`, "PATCH", { moveAfter: after }));
  };

  const setMode = (a: Stop, b: Stop, mode: TravelMode) =>
    run(`leg-${a.id}-${b.id}`, () => mutate("/legs", "PUT", { fromStopId: a.id, toStopId: b.id, mode }), `${a.name} to ${b.name} is now by ${MODE_META[mode].label.toLowerCase()}`);

  async function loadIdeas(s: Stop, refresh = false) {
    setIdeas((x) => ({ ...x, [s.id]: "loading" }));
    try {
      const d = await api<Suggestions>(`/api/trips/${trip.id}/suggest`, { body: { stopId: s.id, refresh }, token: activeToken(trip.id) });
      setIdeas((x) => ({ ...x, [s.id]: d }));
    } catch (e) {
      setIdeas((x) => ({ ...x, [s.id]: { error: e instanceof ApiError ? e.message : "Suggestions unavailable" } }));
    }
  }

  let totalKm = 0;
  let totalMin = 0;
  for (let i = 0; i < stops.length - 1; i++) {
    const est = estimateLeg(stops[i], stops[i + 1], legOf(stops[i].id, stops[i + 1].id)?.mode ?? "car");
    if (est) {
      totalKm += est.km;
      totalMin += est.minutes;
    }
  }

  const InsertButton = ({ after, label }: { after: string | null; label: string }) =>
    closed ? null : (
      <button
        onClick={() => setSheet({ stop: null, after, label })}
        className="group flex items-center gap-1.5 rounded-full border border-dashed border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-500 transition hover:border-brand-500 hover:text-brand-700"
      >
        <Plus className="size-3.5" /> {label}
      </button>
    );

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_400px]">
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-slate-500">
            {stops.length} stops{totalKm > 0 && <> · about {Math.round(totalKm).toLocaleString("en-IN")} km · {fmtDuration(totalMin)} travelling</>}
          </p>
          <Button size="sm" variant="secondary" className="lg:hidden" onClick={() => setShowMap((v) => !v)}>
            <MapIcon className="size-4" /> {showMap ? "Hide map" : "Show map"}
          </Button>
        </div>

        {showMap && (
          <div className="mb-4 h-56 overflow-hidden rounded-[var(--radius-card)] border border-slate-200 lg:hidden">
            {located ? <RouteMap stops={stops} legs={legs} /> : <MapPlaceholder />}
          </div>
        )}

        <div className="mb-2 flex justify-center">
          <InsertButton after={null} label="Add a stop before the start" />
        </div>

        <ol className="relative">
          {stops.map((s, i) => {
            const next = stops[i + 1];
            const leg = next ? legOf(s.id, next.id) : undefined;
            const mode = leg?.mode ?? "car";
            const est = next ? estimateLeg(s, next, mode) : null;
            const isEnd = i === 0 || i === stops.length - 1;
            const spent = expenses.filter((e) => e.stopId === s.id).reduce((a, e) => a + e.baseAmount, 0);
            const idea = ideas[s.id];
            return (
              <li key={s.id} className="relative">
                <Card className={cx("relative p-4", busy === `move-${s.id}` && "opacity-60")}>
                  <div className="flex items-start gap-3">
                    <span className={cx("flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold", isEnd ? "bg-brand-600 text-white" : "border-2 border-brand-600 bg-white text-brand-700")}>{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-semibold">{s.name}</h3>
                        {i === 0 && <Badge tone="brand">Origin</Badge>}
                        {i === stops.length - 1 && stops.length > 1 && <Badge tone="brand">Destination</Badge>}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-500">
                        {s.arriveAt && <span>Arrive {fmtDateTime(s.arriveAt, trip.timezone)}</span>}
                        {s.departAt && <span>Leave {fmtDateTime(s.departAt, trip.timezone)}</span>}
                        {s.stayMinutes != null && s.stayMinutes > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="size-3" /> {fmtDuration(s.stayMinutes)} stay
                          </span>
                        )}
                        {spent > 0 && <span className="font-medium text-slate-600">{money(spent)} spent here</span>}
                      </div>
                      {s.notes && <p className="mt-1.5 text-sm text-slate-600">{s.notes}</p>}
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button onClick={() => (idea && idea !== "loading" ? setIdeas((x) => { const y = { ...x }; delete y[s.id]; return y; }) : loadIdeas(s))} className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100">
                          {idea === "loading" ? <Loader2 className="size-3.5 animate-spin" /> : <Lightbulb className="size-3.5" />} {idea && idea !== "loading" ? "Hide ideas" : "Places & food ideas"}
                        </button>
                        {!closed && (
                          <button onClick={() => openExpense(null, { stopId: s.id })} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200">
                            <Receipt className="size-3.5" /> Add expense here
                          </button>
                        )}
                      </div>
                    </div>
                    {!closed && (
                      <div className="relative">
                        <button onClick={() => setMenu(menu === s.id ? null : s.id)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label={`Actions for ${s.name}`}>
                          <MoreHorizontal className="size-5" />
                        </button>
                        {menu === s.id && (
                          <>
                            <div className="fixed inset-0 z-10" onClick={() => setMenu(null)} />
                            <div className="absolute right-0 z-20 mt-1 w-44 animate-in rounded-xl border border-slate-100 bg-white p-1 shadow-pop">
                              {[
                                { k: "edit", icon: Pencil, label: "Edit details", on: () => setSheet({ stop: s }) },
                                ...(i > 0 ? [{ k: "up", icon: ArrowUp, label: "Move earlier", on: () => move(i, -1) }] : []),
                                ...(next ? [{ k: "down", icon: ArrowDown, label: "Move later", on: () => move(i, 1) }] : []),
                                ...(stops.length > 2
                                  ? [{ k: "del", icon: Trash2, label: "Remove stop", on: () => confirm(`Remove ${s.name} from the route?`) && run(`del-${s.id}`, () => mutate(`/stops/${s.id}`, "DELETE"), `${s.name} removed`) }]
                                  : []),
                              ].map((a) => (
                                <button
                                  key={a.k}
                                  onClick={() => {
                                    setMenu(null);
                                    a.on();
                                  }}
                                  className={cx("flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-slate-50", a.k === "del" && "text-rose-600")}
                                >
                                  <a.icon className="size-4" /> {a.label}
                                </button>
                              ))}
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                  {idea && idea !== "loading" && (
                    <div className="mt-3 rounded-xl bg-amber-50/60 p-3 text-sm">
                      {"error" in idea ? (
                        <p className="text-amber-900">{idea.error}</p>
                      ) : (
                        <>
                          <p className="text-slate-700">{idea.summary}</p>
                          <div className="mt-2 grid gap-3 sm:grid-cols-2">
                            <IdeaList icon={Landmark} title="Places to visit" items={idea.places} />
                            <IdeaList icon={Utensils} title="Local food" items={idea.food} />
                          </div>
                          {idea.tips.length > 0 && <IdeaList icon={Lightbulb} title="Tips" items={idea.tips} className="mt-3" />}
                          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                            <span>
                              {idea.stayHint ? `Suggested stay: ${idea.stayHint} · ` : ""}
                              {idea.source === "gemini" ? "Suggested by Gemini" : "From the built-in guide"}. Suggestions only.
                            </span>
                            <button onClick={() => loadIdeas(s, true)} className="inline-flex items-center gap-1 font-medium text-amber-800">
                              <RefreshCw className="size-3" /> Refresh
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </Card>

                {next && (
                  <div className="relative flex flex-wrap items-center gap-2 py-3 pl-[1.85rem]">
                    <span className="absolute bottom-0 left-[1.95rem] top-0 w-0.5 bg-brand-200" aria-hidden />
                    <div className="relative ml-4 flex items-center gap-2 rounded-xl bg-white py-1 pl-2 pr-1 shadow-card">
                      {(() => {
                        const Icon = MODE_META[mode].icon;
                        return <Icon className="size-4 text-brand-600" />;
                      })()}
                      <Select
                        aria-label={`Travel mode from ${s.name} to ${next.name}`}
                        value={mode}
                        disabled={closed || busy === `leg-${s.id}-${next.id}`}
                        onChange={(e) => setMode(s, next, e.target.value as TravelMode)}
                        className="h-8 w-auto border-0 py-0 pl-1 text-sm font-medium focus:ring-0"
                      >
                        {TRAVEL_MODES.map((m) => (
                          <option key={m} value={m}>
                            {MODE_META[m].label}
                          </option>
                        ))}
                      </Select>
                    </div>
                    {est && (
                      <span className="relative text-xs text-slate-500">
                        ~{Math.round(est.km)} km · ~{fmtDuration(est.minutes)}
                      </span>
                    )}
                    <span className="relative ml-auto">
                      <InsertButton after={s.id} label="Insert stop" />
                    </span>
                  </div>
                )}
              </li>
            );
          })}
        </ol>

        <div className="mt-3 flex justify-center">
          <InsertButton after={stops[stops.length - 1]?.id ?? null} label="Add a stop at the end" />
        </div>
        <p className="mt-4 text-center text-xs text-slate-400">Changes to the route show up for everyone in the group within a few seconds.</p>
      </div>

      <div className="hidden lg:block">
        <div className="sticky top-28 h-[calc(100dvh-9rem)] overflow-hidden rounded-[var(--radius-card)] border border-slate-200 bg-white">
          {located ? <RouteMap stops={stops} legs={legs} /> : <MapPlaceholder />}
        </div>
      </div>

      {sheet && <StopSheet stop={sheet.stop} afterStopId={sheet.after} insertLabel={sheet.label} onClose={() => setSheet(null)} />}
    </div>
  );
}

function IdeaList({ icon: Icon, title, items, className }: { icon: typeof Lightbulb; title: string; items: string[]; className?: string }) {
  if (!items.length) return null;
  return (
    <div className={className}>
      <p className="mb-1 flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-amber-900">
        <Icon className="size-3.5" /> {title}
      </p>
      <ul className="list-disc space-y-0.5 pl-5 text-slate-700">
        {items.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
    </div>
  );
}

function MapPlaceholder() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 bg-slate-50 p-6 text-center text-sm text-slate-500">
      <MapIcon className="size-8 text-slate-300" />
      Pick places from the search suggestions when adding stops to see the route on a map.
    </div>
  );
}
