/**
 * The order a list is shown in when what it holds changes without the user moving anything: every name that was shown
 * keeps its place, a name that is gone leaves, a new name goes last (in the order `now` gives the new ones). The first
 * time (`shown` undefined) the order is `now`'s. Owner 2026-12-05: a list never moves its rows by itself — pressing a
 * row's button (「使用」: another clip becomes the one that plays) must not reorder the list.
 */
export function stableOrder(shown: readonly string[] | undefined, now: readonly string[]): string[] {
  if (!shown) return [...new Set(now)]
  const has = new Set(now)
  const kept = shown.filter(x => has.has(x))
  const seen = new Set(kept)
  return [...kept, ...[...new Set(now)].filter(x => !seen.has(x))]
}
