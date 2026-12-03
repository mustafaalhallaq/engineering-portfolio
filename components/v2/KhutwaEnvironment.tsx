'use client';
/**
 * Environment 07: entrepreneurship and technology.
 *
 * Styled after Khutwa's public site (deep olive, sage and amber, a serif display face),
 * so the page reads as the venture's own chapter. Everything said about the platform is
 * taken from its public pages at https://khutwajo.com/ (checked 2 December 2026). The
 * "From profile to decision" panel is drawn here from the steps the public site lists:
 * it is not a screenshot and shows no real listings, users or organisations. No logo,
 * figures or internal documents are shown.
 */
import { useState } from 'react';
import localFont from 'next/font/local';
import KhutwaMap from './KhutwaMap';
import KhutwaMethod from './KhutwaMethod';
import VisitKhutwa from './VisitKhutwa';

const display = localFont({
  src: [
    { path: '../../app/fonts/playfair-display-latin-600-normal.woff2', weight: '600', style: 'normal' },
    { path: '../../app/fonts/playfair-display-latin-600-italic.woff2', weight: '600', style: 'italic' },
  ],
  variable: '--font-khutwa', display: 'swap',
});

const STEPS = [
  { n: '01', title: 'Build a profile once', text: 'Major, year, skills and CV, entered once. The platform can read a CV to fill most of it.', rows: ['Major and year', 'Skills', 'CV attached'] },
  { n: '02', title: 'See the match first', text: 'Each opportunity shows how well the student fits and what is missing, before they apply.', rows: ['Major', 'Skills required', 'What to work on'] },
  { n: '03', title: 'Apply with what is asked', text: 'Documents, questions and a cover letter in one form, kept as a draft until it is sent.', rows: ['Documents', 'Questions', 'Cover letter'] },
  { n: '04', title: 'Follow it to a decision', text: 'Every application is followed to an answer, with feedback when the answer is no.', rows: ['Submitted', 'Interview', 'Decision'] },
];

const AUDIENCES = [
  { who: 'Students and graduates', what: 'Verified internships, apprenticeships and exchange programmes in one place, free to search and apply.' },
  { who: 'Companies and organisations', what: 'Post opportunities, compare applicants with their match, and move them through interviews to a decision.' },
  { who: 'Universities', what: 'Confirm their students, approve what needs their endorsement, and see where students apply and are accepted.' },
];

const STREAMS = [
  { id: 'plan', title: 'Financial planning', text: 'Planning and forecasting for 2026 to 2029.' },
  { id: 'cost', title: 'Cost modelling', text: 'The platform’s costs, including AI and IT services and the cost of serving each user.' },
  { id: 'price', title: 'Pricing and break-even', text: 'Using the cost model to shape the pricing plans and the break-even point.' },
  { id: 'budget', title: 'Budget and tax', text: 'Setting the marketing budget and reviewing the tax position.' },
  { id: 'invest', title: 'Business development', text: 'Investor and pitch materials, and the search for funding and grants.' },
];

const TIMELINE = [
  { when: '2026', what: 'Co-founded Khutwa and took on the role of Chief Financial Officer.' },
  { when: 'April 2026', what: 'Took part with Khutwa in the Queen Rania Center for Entrepreneurship (QRCE) programme, including its session on finance for start-ups.' },
  { when: 'December 2026', what: 'The platform is public at khutwajo.com, with sign-up, opportunity listings and a guidance library.' },
];

export default function KhutwaEnvironment() {
  const [step, setStep] = useState(0);
  const [stream, setStream] = useState(STREAMS[0].id);
  const s = STREAMS.find((x) => x.id === stream)!;
  const st = STEPS[step];
  return (
    <div className={`khutwa ${display.variable}`}>
      <section className="k-hero" aria-labelledby="k-title">
        <div className="wrap k-hero-grid">
          <div>
            <p className="mono k-kicker">Environment 07 · Entrepreneurship and technology</p>
            <h1 id="k-title" className="k-display">Khutwa <span lang="ar" className="k-ar">خطوة</span></h1>
            <p className="k-lede">Arabic for <em>a step</em>. A platform for verified internships, apprenticeships and exchange programmes for university students and graduates in Jordan.</p>
            <p className="k-role"><strong>Co-Founder &amp; Chief Financial Officer.</strong> I run the venture’s financial modelling and planning, and its investor and funding work.</p>
            <div className="k-actions">
              <VisitKhutwa />
              <a href="#k-cfo" className="k-ghost">My role as CFO</a>
            </div>
            <p className="mono k-status"><i aria-hidden="true" /> Public at khutwajo.com · checked 2 December 2026</p>
          </div>

          <figure className="k-preview" aria-labelledby="k-prev-t">
            <div className="k-preview-head">
              <p id="k-prev-t" className="mono m-0">From profile to decision</p>
              <p className="mono m-0 k-preview-tag">Drawn from the public site · not a screenshot</p>
            </div>
            <div className="k-steps" role="tablist" aria-label="How applying works">
              {STEPS.map((x, i) => (
                <button key={x.n} type="button" role="tab" aria-selected={i === step} onClick={() => setStep(i)}>
                  <span className="mono">{x.n}</span>{x.title}
                </button>
              ))}
            </div>
            <div className="k-panel" role="tabpanel" aria-live="polite">
              <p className="k-panel-t">{st.title}</p>
              <p className="k-panel-x">{st.text}</p>
              <ol className="k-track" aria-label="Stages in this step">
                {st.rows.map((r, i) => <li key={r} style={{ ['--d' as string]: `${i * 90}ms` }}><span aria-hidden="true" />{r}</li>)}
              </ol>
              <div className="k-progress" aria-hidden="true"><i style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} /></div>
            </div>
          </figure>
        </div>
      </section>

      <section className="k-band" aria-labelledby="k-who">
        <div className="wrap">
          <h2 id="k-who" className="k-h2">One place for <em>each side</em> of the first job</h2>
          <div className="k-aud">
            {AUDIENCES.map((a) => <div key={a.who}><p className="mono k-aud-k">{a.who}</p><p>{a.what}</p></div>)}
          </div>
          <p className="mono k-src">Described from khutwajo.com. Every organisation and listing there is checked by the Khutwa team before it is published.</p>
        </div>
      </section>

      <section id="k-cfo" className="k-band k-band-2" aria-labelledby="k-cfo-t">
        <div className="wrap k-cfo-grid">
          <div>
            <h2 id="k-cfo-t" className="k-h2">My work as <em>CFO</em></h2>
            <div className="k-streams" role="tablist" aria-label="CFO workstreams">
              {STREAMS.map((x, i) => (
                <button key={x.id} role="tab" type="button" aria-selected={stream === x.id} onClick={() => setStream(x.id)}><span className="mono">{String(i + 1).padStart(2, '0')}</span> {x.title}</button>
              ))}
            </div>
            <p className="k-stream-text" role="tabpanel">{s.text}</p>
            <KhutwaMethod active={stream} />
            <p className="mono k-src">Financial models, ownership and internal documents are confidential and are not published.</p>
          </div>
          <div>
            <KhutwaMap />
          </div>
        </div>
      </section>

      <section className="k-band" aria-labelledby="k-time">
        <div className="wrap">
          <h2 id="k-time" className="k-h2">Timeline</h2>
          <ol className="k-timeline">
            {TIMELINE.map((t) => <li key={t.when}><span className="mono">{t.when}</span><p>{t.what}</p></li>)}
          </ol>
          <div className="k-actions mt-8"><VisitKhutwa /></div>
        </div>
      </section>
    </div>
  );
}
