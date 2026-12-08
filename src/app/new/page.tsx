import type { Metadata } from "next";
import { NewTripForm } from "@/components/new-trip/NewTripForm";
import { BackHeader } from "@/components/shell/BackHeader";

export const metadata: Metadata = { title: "New trip · TripSplit" };

/** Create a trip. The creator becomes its admin and lands on the invite sheet. */
export default function NewTripPage() {
  return (
    <div className="min-h-dvh">
      <BackHeader />
      <main id="main" className="mx-auto max-w-5xl px-6 pb-16 pt-6">
        <div className="max-w-xl">
          <h1 className="font-serif text-headline text-ink">New trip</h1>
          <p className="mt-3 text-[15px] text-muted">You will be the trip admin. Stops, travel modes and invites come next.</p>
          <NewTripForm />
        </div>
      </main>
    </div>
  );
}
