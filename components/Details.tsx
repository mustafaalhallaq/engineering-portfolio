import type { DetailBlock } from '@/lib/types';
import { md, tex } from '@/lib/markdown';

export default function Details({ blocks }: { blocks: DetailBlock[] }) {
  return (
    <div className="mt-8">
      {blocks.map((b) => (
        <details key={b.title} className="calc">
          <summary>
            <span>{b.title}</span>
            <span className="plus" aria-hidden="true">+</span>
          </summary>
          <div className="calc-body">
            {b.equations?.map((e, i) => (
              <div key={i}>
                <div className="overflow-x-auto" dangerouslySetInnerHTML={{ __html: tex(e.tex) }} />
                {e.note && <p className="text-sm muted">{e.note}</p>}
              </div>
            ))}
            {b.body && <div className="prose mt-2 text-[0.97rem]" dangerouslySetInnerHTML={{ __html: md(b.body) }} />}
            {b.table && (
              <div className="table-scroll mt-4">
                <table className="data">
                  <thead><tr>{b.table.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
                  <tbody>{b.table.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
                </table>
                {b.table.caption && <p className="figure-num mt-2">{b.table.caption}</p>}
              </div>
            )}
          </div>
        </details>
      ))}
    </div>
  );
}
