/** Plain explanation of how join and leave times affect who shares an expense. */
export function CostRules() {
  return (
    <ul className="max-w-prose space-y-2 text-sm text-muted">
      <li>Someone who joins on Day 3 is only included by default in expenses dated on or after their join time.</li>
      <li>Someone marked as left is not included in expenses dated after they left.</li>
      <li>A Trip Admin can still include them in a specific expense, and can correct join or leave times.</li>
    </ul>
  );
}
