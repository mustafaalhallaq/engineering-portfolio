import Link from 'next/link';
export default function NotFound() {
  return (
    <div className="wrap py-24">
      <p className="mono text-muted">404</p>
      <h1 className="display mt-4 text-[clamp(2.4rem,1.6rem+3vw,4rem)]">This page is not on the drawing.</h1>
      <p className="mt-6"><Link href="/" className="link-arrow">Return to the home page</Link></p>
    </div>
  );
}
