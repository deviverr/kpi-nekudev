// Layout → SVG string. The same markup is used on screen (styled by CSS classes) and for export (black on white).
import { FONT, LH, type Layout, type Shape } from './layout';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const r1 = (n: number) => Math.round(n * 10) / 10;
const pts = (a: [number, number][]) => a.map(([x, y]) => `${r1(x)},${r1(y)}`).join(' ');

export const SW = 1.4; // main line weight (ISO 5807 does not fix it; 1.4 px ≈ 0.4 mm at 96 dpi print)

function outline(s: Shape): string {
  const { x, y, w, h } = s;
  switch (s.type) {
    case 'term': return `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" rx="${r1(h / 2)}"/>`;
    case 'proc': return `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}"/>`;
    case 'pre': return `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}"/><path d="M${r1(x + 9)} ${r1(y)}V${r1(y + h)}M${r1(x + w - 9)} ${r1(y)}V${r1(y + h)}" fill="none"/>`;
    case 'io': { const k = 12; return `<polygon points="${pts([[x + k, y], [x + w, y], [x + w - k, y + h], [x, y + h]])}"/>`; }
    case 'dec': return `<polygon points="${pts([[x + w / 2, y], [x + w, y + h / 2], [x + w / 2, y + h], [x, y + h / 2]])}"/>`;
    case 'hex': { const k = 14; return `<polygon points="${pts([[x + k, y], [x + w - k, y], [x + w, y + h / 2], [x + w - k, y + h], [x + k, y + h], [x, y + h / 2]])}"/>`; }
    case 'lim1': { const k = 10; return `<polygon points="${pts([[x + k, y], [x + w - k, y], [x + w, y + k], [x + w, y + h], [x, y + h], [x, y + k]])}"/>`; }
    case 'lim2': { const k = 10; return `<polygon points="${pts([[x, y], [x + w, y], [x + w, y + h - k], [x + w - k, y + h], [x + k, y + h], [x, y + h - k]])}"/>`; }
    case 'conn': return `<circle cx="${r1(x + w / 2)}" cy="${r1(y + h / 2)}" r="${r1(w / 2)}"/>`;
  }
}

function arrowHead(x1: number, y1: number, x2: number, y2: number, at: number): string {
  const L = 9, W = 3.6;
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len;
  const tx = x1 + dx * at + (at === 1 ? 0 : ux * L / 2), ty = y1 + dy * at + (at === 1 ? 0 : uy * L / 2);
  const bx = tx - ux * L, by = ty - uy * L;
  return `<polygon class="ah" points="${pts([[tx, ty], [bx - uy * W, by + ux * W], [bx + uy * W, by - ux * W]])}"/>`;
}

/** current.part: 'step' (loop-limit end) or 'case<i>' (a switch decision); other parts highlight the main shape. */
export interface SvgOpts { current?: { node: string; step?: boolean; part?: string } | null; selected?: string | null; error?: string | null; interactive?: boolean; title?: string }

export function toSvg(L: Layout, o: SvgOpts = {}): string {
  const W = Math.ceil(L.w), H = Math.ceil(L.h);
  const out: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Arial, Helvetica, sans-serif" font-size="${FONT}"${o.interactive ? '' : ' role="img"'}>`);
  if (o.title) out.push(`<title>${esc(o.title)}</title>`);
  out.push(`<rect class="bg" width="${W}" height="${H}" fill="#fff"/>`);
  // connectors
  out.push(`<g class="lines" fill="none" stroke="#000" stroke-width="${SW}" stroke-linejoin="miter">`);
  const heads: string[] = [];
  for (const l of L.lines) {
    if (l.pts.length < 2) continue;
    out.push(`<polyline points="${pts(l.pts)}"${l.dashed ? ' stroke-dasharray="5 3" stroke-width="1"' : ''}/>`);
    if (l.dashed) continue;
    for (let i = 1; i < l.pts.length; i++) {
      const [x1, y1] = l.pts[i - 1]!, [x2, y2] = l.pts[i]!;
      const last = i === l.pts.length - 1;
      if (last && l.arrow) heads.push(arrowHead(x1, y1, x2, y2, 1));
      else if (y2 < y1 - 40) heads.push(arrowHead(x1, y1, x2, y2, 0.5));
    }
  }
  out.push('</g>');
  out.push(`<g class="heads" fill="#000" stroke="none">${heads.join('')}</g>`);
  // shapes
  const cur = o.current;
  const want = cur ? (cur.part ?? (cur.step ? 'step' : undefined)) : undefined;
  const part = cur && want && L.shapes.some((s) => s.node === cur.node && s.part === want) ? want : undefined;
  for (const s of L.shapes) {
    const isCur = !!cur && s.node === cur.node && s.part === part;
    const cls = ['shape', isCur ? 'cur' : '', s.node === o.selected ? 'sel' : '', s.node === o.error ? 'err' : ''].filter(Boolean).join(' ');
    const attrs = o.interactive && s.node !== 'conn' ? ` tabindex="0" role="button" data-node="${esc(s.node)}" aria-label="${esc(s.desc)}"${s.node === o.selected ? ' aria-pressed="true"' : ''}` : '';
    out.push(`<g class="${cls}"${attrs}>`);
    out.push(`<g class="outline" fill="#fff" stroke="#000" stroke-width="${SW}">${outline(s)}</g>`);
    const cx = s.x + s.w / 2, cy = s.y + s.h / 2;
    const y0 = cy - ((s.text.length - 1) * LH) / 2;
    out.push(`<text class="t" fill="#000" text-anchor="middle" dominant-baseline="central">${s.text.map((t, i) => `<tspan x="${r1(cx)}" y="${r1(y0 + i * LH)}">${esc(t)}</tspan>`).join('')}</text>`);
    out.push('</g>');
  }
  for (const c of L.comments) {
    out.push(`<g class="cmt"><path class="br" d="M${r1(c.x + 8)} ${r1(c.y)}H${r1(c.x)}V${r1(c.y + c.h)}H${r1(c.x + 8)}" fill="none" stroke="#000" stroke-width="1"/>`);
    out.push(`<text class="t" fill="#000" font-size="${FONT - 1}">${c.text.map((t, i) => `<tspan x="${r1(c.x + 6)}" y="${r1(c.y + 4 + LH * 0.75 + i * LH)}">${esc(t)}</tspan>`).join('')}</text></g>`);
  }
  for (const t of L.labels) out.push(`<text class="t lbl" fill="#000" font-size="${FONT - 1}" text-anchor="${t.anchor}" x="${r1(t.x)}" y="${r1(t.y)}">${esc(t.s)}</text>`);
  out.push('</svg>');
  return out.join('');
}

