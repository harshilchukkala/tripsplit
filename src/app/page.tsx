"use client";

import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ui";
import { HomeActions, JoinWithCode } from "@/components/home/HomeActions";
import { FeatureList, IntroHeadline } from "@/components/home/Intro";
import { TripList, TripListSkeleton, groupTrips } from "@/components/home/TripList";
import { useSavedTrips } from "@/components/home/useSavedTrips";

/** Home: the trips saved on this device, or a short introduction on a first visit. */
export default function Home() {
  const { saved, summaries, forget } = useSavedTrips();
  const firstVisit = saved !== null && saved.length === 0;
  const groups = saved && summaries ? groupTrips(saved, summaries) : null;

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-4">
        <Logo />
        <ThemeToggle />
      </header>

      <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-6 pb-16 pt-8 sm:pt-12">
        {saved === null ? null : firstVisit ? (
          <>
            <IntroHeadline />
            <div className="mt-8 space-y-8">
              <HomeActions />
              <JoinWithCode />
            </div>
            <FeatureList />
          </>
        ) : (
          <div className="max-w-xl">
            <h1 className="font-serif text-headline text-ink">Trips</h1>
            <div className="mt-6">
              <HomeActions />
            </div>
            {groups && summaries ? (
              <>
                <TripList title="Active" trips={groups.active} summaries={summaries} onForget={forget} />
                <TripList title="Past" trips={groups.past} summaries={summaries} onForget={forget} />
              </>
            ) : (
              <TripListSkeleton count={saved.length} />
            )}
            <div className="mt-4">
              <JoinWithCode />
            </div>
          </div>
        )}
      </main>

      <footer className="mx-auto w-full max-w-5xl border-t border-hairline px-6 py-6 text-xs text-muted">
        Your trips are remembered on this device. Built for GDG IIT Patna x Hack2Skill Prompt Wars.
      </footer>
    </div>
  );
}
