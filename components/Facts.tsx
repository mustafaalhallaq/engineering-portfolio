import type { Fact } from '@/lib/types';

/** Spec-sheet style table of figures, each labelled with how it was obtained. */
export default function Facts({ facts, columns = 3, dark = false }: { facts: Fact[]; columns?: 2 | 3; dark?: boolean }) {
  const cols = columns === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3';
  return (
    <dl className={`grid grid-cols-1 border-t border-line ${cols}`}>
      {facts.map((f) => (
        <div key={f.label} className="border-b border-line py-4 pr-6">
          <dt className="text-sm text-muted">{f.label}</dt>
          <dd className="m-0 mt-1">
            <span className="flex flex-wrap items-baseline gap-x-2">
              <span className={`text-[1.65rem] leading-tight [font-stretch:108%] font-[540] tracking-[-0.01em] ${dark ? '' : 'text-ink'}`}>{f.value}</span>
              {f.unit && <span className="mono text-muted">{f.unit}</span>}
            </span>
            <span className="mt-1.5 flex flex-wrap items-baseline gap-x-3">
              <span className="ev" data-ev={f.evidence}>{f.evidence}</span>
              {f.note && <span className="text-xs text-muted">{f.note}</span>}
            </span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
