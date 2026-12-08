import { Skeleton } from "@/components/ui";

/** Shown while a page's code loads during navigation. */
export default function Loading() {
  return (
    <main id="main" className="mx-auto max-w-xl px-6 py-16" aria-busy="true">
      <p className="sr-only" role="status">
        Loading
      </p>
      <Skeleton className="h-9 w-2/3" />
      <Skeleton className="mt-4 h-4 w-1/2" />
      <Skeleton className="mt-10 h-12 w-full" />
    </main>
  );
}
