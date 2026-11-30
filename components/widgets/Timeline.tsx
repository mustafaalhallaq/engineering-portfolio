interface Item { date: string; title: string; state: 'done' | 'ongoing' | 'upcoming'; text: string }

const stateLabel = { done: 'Completed', ongoing: 'In progress', upcoming: 'Upcoming' };

export default function Timeline({ items }: { items: Item[] }) {
  return (
    <ol className="relative m-0 list-none border-l border-line-strong p-0 pl-6 sm:pl-8">
      {items.map((it, i) => (
        <li key={i} className="relative pb-8 last:pb-0">
          <span aria-hidden="true"
            className={`absolute -left-[31px] top-1.5 block h-3 w-3 border sm:-left-[39px] ${it.state === 'done' ? 'border-ink bg-ink' : it.state === 'ongoing' ? 'border-accent bg-accent' : 'border-line-strong bg-paper'}`} />
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <span className="mono text-muted">{it.date}</span>
            <span className="ev" data-ev={it.state === 'done' ? 'measured' : it.state === 'ongoing' ? 'design target' : 'calculated'}>{stateLabel[it.state]}</span>
          </div>
          <div className="h-sub mt-1">{it.title}</div>
          <p className="m-0 mt-1 max-w-[60ch] text-ink-2">{it.text}</p>
        </li>
      ))}
    </ol>
  );
}
