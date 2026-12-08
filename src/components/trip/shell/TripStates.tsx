"use client";

import { useRouter } from "next/navigation";
import { Button, Empty, Skeleton } from "@/components/ui";
import type { ApiError } from "@/lib/client/api";

/** Placeholder layout while the trip loads for the first time. */
export function TripLoading() {
  return (
    <main id="main" className="mx-auto max-w-5xl px-6 py-6" aria-busy="true">
      <p className="sr-only" role="status">
        Loading the trip
      </p>
      <Skeleton className="h-7 w-1/2 max-w-xs" />
      <Skeleton className="mt-2 h-4 w-1/3 max-w-48" />
      <Skeleton className="mt-10 h-12 w-48" />
      <Skeleton className="mt-4 h-4 w-64" />
      <div className="mt-10 space-y-4">
        <Skeleton className="h-14" />
        <Skeleton className="h-14" />
        <Skeleton className="h-14" />
      </div>
    </main>
  );
}

/** The trip could not be opened: it does not exist, or this device has not joined it. */
export function TripError({ error }: { error: ApiError }) {
  const router = useRouter();
  const missing = error.status === 404;
  return (
    <main id="main" className="mx-auto max-w-xl px-6 py-16">
      <h1 className="font-serif text-headline text-ink">{missing ? "Trip not found" : "You have not joined this trip"}</h1>
      <Empty
        action={<Button onClick={() => router.push("/")}>Go to your trips</Button>}
      >
        {missing ? "It may have been deleted by its admin." : `${error.message} Ask someone in the trip for the invite link.`}
      </Empty>
    </main>
  );
}
