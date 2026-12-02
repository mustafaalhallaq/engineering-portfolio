/**
 * The one link to the Khutwa platform. Opens in a new tab; the site itself is never
 * modified or embedded here.
 */
export const KHUTWA_URL = 'https://khutwajo.com/';

export default function VisitKhutwa({ variant = 'button', label = 'Visit Khutwa', className = '' }: { variant?: 'button' | 'link' | 'inline'; label?: string; className?: string }) {
  return (
    <a href={KHUTWA_URL} target="_blank" rel="noopener noreferrer" className={`visit-khutwa is-${variant} ${className}`}
      aria-label={`${label} at khutwajo.com (opens in a new tab)`} data-cursor-label="Open">
      <span>{label}</span>
      <svg aria-hidden="true" viewBox="0 0 12 12" width="12" height="12"><path d="M3.5 2.5h6v6M9.5 2.5l-7 7" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>
    </a>
  );
}
