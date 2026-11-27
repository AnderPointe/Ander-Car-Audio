'use client';
import type { EngineWarning } from '@/engine';

const STYLE = {
  critical: 'border-red-500/50 bg-red-500/10 text-red-300',
  warning: 'border-orange/50 bg-orange/10 text-orange',
  info: 'border-line bg-ink text-neutral-300',
} as const;

export function Warnings({ items, empty = 'No issues found.' }: { items: EngineWarning[]; empty?: string }) {
  const seen = new Set<string>();
  const list = items.filter((w) => (seen.has(w.code + w.message) ? false : (seen.add(w.code + w.message), true)));
  if (!list.length) return <p className="text-sm text-neutral-500">{empty}</p>;
  const order = { critical: 0, warning: 1, info: 2 };
  return (
    <ul className="space-y-2">
      {list
        .sort((a, b) => order[a.severity] - order[b.severity])
        .map((w) => (
          <li key={w.code + w.message} className={`rounded border px-3 py-2 text-sm ${STYLE[w.severity]}`}>
            <span className="mr-2 text-[10px] font-bold uppercase tracking-wider">{w.severity}</span>
            {w.message}
          </li>
        ))}
    </ul>
  );
}
