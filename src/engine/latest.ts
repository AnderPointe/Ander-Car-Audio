/**
 * latest.ts — stale-result rejection for off-thread work (AA-210).
 * Each request gets an increasing id; only the newest id's response is
 * accepted, so rapid slider changes never paint an older geometry.
 */
export function createLatestGate() {
  let latest = 0;
  return {
    next(): number {
      latest += 1;
      return latest;
    },
    accept(id: number): boolean {
      return id === latest;
    },
    get current() {
      return latest;
    },
  };
}
