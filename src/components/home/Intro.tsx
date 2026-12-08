import { Rows, Section } from "@/components/ui";

const FEATURES = [
  "Routes with any number of stops, a travel mode for every leg, and a map.",
  "Expenses split equally, by exact amounts, shares or percent, in any currency, rounded to the paisa.",
  "People who join late or leave early only pay for the part of the trip they were there for.",
  "A settle-up plan with the fewest payments, plus a summary by day, category and person.",
  "Invite by link or code. Everyone sees changes within a few seconds.",
];

/** First-visit headline and one or two plain sentences. */
export function IntroHeadline() {
  return (
    <>
      <h1 className="max-w-xl font-serif text-headline text-ink sm:text-display">Group trips, split fairly.</h1>
      <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-muted">
        TripSplit keeps the route of a multi-stop trip and the money spent along the way in one shared place. People who join halfway only pay for what they were there
        for, and at the end everyone settles up in the fewest payments.
      </p>
    </>
  );
}

/** Short hairline list of what the app does, shown under the actions on a first visit. */
export function FeatureList() {
  return (
    <Section title="What it does" className="mt-6 max-w-xl">
      <Rows>
        {FEATURES.map((f) => (
          <li key={f} className="py-3 text-[15px] text-ink">
            {f}
          </li>
        ))}
      </Rows>
    </Section>
  );
}
