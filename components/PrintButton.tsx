'use client';
export default function PrintButton() {
  return <button type="button" onClick={() => window.print()} className="btn btn-ghost no-print">Print summary</button>;
}
