"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button, Field, Input, useToast } from "@/components/ui";
import { api, ApiError } from "@/lib/client/api";
import { saveIdentity } from "@/lib/client/session";

interface DemoResponse {
  tripId: string;
  members: { memberId: string; name: string; token: string; role: string }[];
}

/** "New trip" and "Open the sample trip". The sample saves every member so people can be switched. */
export function HomeActions() {
  const router = useRouter();
  const toast = useToast();
  const [demoLoading, setDemoLoading] = useState(false);

  async function openSample() {
    setDemoLoading(true);
    try {
      const d = await api<DemoResponse>("/api/demo", { method: "POST" });
      // Saved last becomes active, so reverse to land on the first member (the admin).
      for (const m of [...d.members].reverse())
        saveIdentity({ tripId: d.tripId, tripName: "Rajasthan Trip", memberId: m.memberId, token: m.token, name: m.name, role: m.role });
      router.push(`/trip/${d.tripId}`);
    } catch (e) {
      toast("error", e instanceof ApiError ? e.message : "Could not open the sample trip.");
      setDemoLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 sm:flex-row">
      <Button size="lg" variant="ink" onClick={() => router.push("/new")}>
        <Plus className="size-4" strokeWidth={1.5} aria-hidden /> New trip
      </Button>
      <Button size="lg" variant="outline" onClick={openSample} loading={demoLoading}>
        Open the sample trip
      </Button>
    </div>
  );
}

/** Accepts a bare code ("K7Q2XM") or a pasted invite link (".../join/K7Q2XM"). */
export function parseJoinCode(input: string): string {
  return input
    .trim()
    .replace(/^.*\/join\//i, "")
    .replace(/[^a-z0-9]/gi, "")
    .toUpperCase();
}

/** Join an existing trip with the code or link a friend shared. */
export function JoinWithCode() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const c = parseJoinCode(code);
    if (c.length < 4) return setError("Enter the 6-character code from your invite.");
    router.push(`/join/${c}`);
  }

  return (
    <form onSubmit={submit} noValidate className="max-w-sm">
      <Field label="Join with a code" hint="Or paste the invite link." error={error}>
        {(p) => (
          <div className="flex gap-2">
            <Input
              {...p}
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setError(null);
              }}
              placeholder="K7Q2XM"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              className="min-w-0 flex-1 uppercase placeholder:normal-case"
            />
            <Button type="submit" variant="outline">
              Join
            </Button>
          </div>
        )}
      </Field>
    </form>
  );
}
