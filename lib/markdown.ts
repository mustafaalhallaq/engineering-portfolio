import katex from 'katex';

/** Escapes HTML special characters. */
function esc(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function tex(src: string, display = true): string {
  return katex.renderToString(src, { displayMode: display, throwOnError: false, output: 'html', strict: 'ignore' });
}

function inline(s: string): string {
  // Inline maths first, so that * inside maths is not treated as emphasis.
  const parts = s.split(/(\$[^$]+\$)/g);
  return parts
    .map((p) => {
      if (p.startsWith('$') && p.endsWith('$') && p.length > 2) return tex(p.slice(1, -1), false);
      let h = esc(p);
      h = h.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      h = h.replace(/\*([^*]+)\*/g, '<em>$1</em>');
      h = h.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, t, u) => {
        const ext = /^https?:/.test(u);
        return `<a href="${u}"${ext ? ' rel="noopener noreferrer" target="_blank"' : ''}>${t}</a>`;
      });
      return h;
    })
    .join('');
}

/** Minimal Markdown: paragraphs separated by blank lines, "- " lists, inline emphasis, links and $maths$. */
export function md(src?: string): string {
  if (!src) return '';
  return src
    .trim()
    .split(/\n\s*\n/)
    .map((block) => {
      const lines = block.split('\n');
      if (lines.every((l) => l.trim().startsWith('- '))) {
        return `<ul>${lines.map((l) => `<li>${inline(l.trim().slice(2))}</li>`).join('')}</ul>`;
      }
      return `<p>${inline(lines.join(' '))}</p>`;
    })
    .join('');
}
