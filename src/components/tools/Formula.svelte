<!--
  Visual formula editor (MathLive) with LaTeX / MathML (Word) copy, PNG download (display or inline style,
  1×/2×/4× scale, white background) and a saved list. There is no SVG export: an SVG of HTML+CSS formulas
  needs <foreignObject>, which Word and most non-browser programs show as a blank image.
  The virtual keyboard is toggled by MathLive's own keyboard icon inside the field.
  Props:
    lang   'uk' | 'en'
    latex  preset formula, e.g. '\\int_0^1 x^2\\,dx'

  Fonts: MathLive's own KaTeX_* fonts are bundled by importing `mathlive/fonts.css` (Vite rewrites its
  url(fonts/…) to hashed assets), and `MathfieldElement.fontsDirectory = null` stops MathLive from
  requesting a ./fonts directory that does not exist after bundling. Sounds are disabled the same way.
-->
<script lang="ts">
  import { onMount, onDestroy, tick } from 'svelte';
  import { load, save, toolUsed } from '../../lib/progress';
  import { wrapMath } from '../../tools/calculus/mathml';
  import type { MathfieldElement as MFE } from 'mathlive';

  let { lang, latex = '\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}' }: { lang: 'uk' | 'en'; latex?: string } = $props();

  const T = {
    uk: {
      loading: 'Завантаження редактора…', latex: 'LaTeX', copyLatex: 'Копіювати LaTeX', copyMml: 'Копіювати MathML (для Word)',
      png: 'Зберегти PNG', display: 'Виносний стиль (як окремий рядок у звіті)', scale: 'Розмір', save: 'Зберегти', saved: 'Збережені формули', del: 'Видалити', use: 'Вставити в редактор', copied: 'Скопійовано',
      empty: 'Поки нічого не збережено.', field: 'Поле введення формули', templates: 'Шаблони', clear: 'Очистити', savedOk: 'Збережено',
      pngFail: 'Цей браузер не дозволяє зберегти PNG із формулою. Скопіюйте MathML або LaTeX.', full: 'Список повний (200). Видаліть щось.',
      wordHint: 'MathML вставляється у Word як рівняння, яке можна редагувати (Ctrl+V).', edit: 'Редагувати LaTeX',
    },
    en: {
      loading: 'Loading the editor…', latex: 'LaTeX', copyLatex: 'Copy LaTeX', copyMml: 'Copy MathML (for Word)',
      png: 'Save PNG', display: 'Display style (as a separate line in a report)', scale: 'Size', save: 'Save', saved: 'Saved formulas', del: 'Delete', use: 'Load into editor', copied: 'Copied',
      empty: 'Nothing saved yet.', field: 'Formula input', templates: 'Templates', clear: 'Clear', savedOk: 'Saved',
      pngFail: 'This browser does not allow saving the formula as PNG. Copy MathML or LaTeX instead.', full: 'The list is full (200). Delete something.',
      wordHint: 'MathML pastes into Word as an editable equation (Ctrl+V).', edit: 'Edit LaTeX',
    },
  }[lang];

  const TEMPLATES: { label: string; ins: string; name: { uk: string; en: string } }[] = [
    { label: '\\frac{\\square}{\\square}', ins: '\\frac{#0}{#?}', name: { uk: 'Дріб', en: 'Fraction' } },
    { label: '\\sqrt{\\square}', ins: '\\sqrt{#0}', name: { uk: 'Корінь', en: 'Square root' } },
    { label: '\\sqrt[n]{\\square}', ins: '\\sqrt[#?]{#0}', name: { uk: 'Корінь n-го степеня', en: 'n-th root' } },
    { label: '\\square^{n}', ins: '#0^{#?}', name: { uk: 'Степінь', en: 'Power' } },
    { label: '\\square_{i}', ins: '#0_{#?}', name: { uk: 'Індекс', en: 'Subscript' } },
    { label: '\\int_a^b', ins: '\\int_{#?}^{#?}#0\\,dx', name: { uk: 'Інтеграл', en: 'Integral' } },
    { label: '\\lim\\limits_{x\\to a}', ins: '\\lim_{x\\to #?}#0', name: { uk: 'Границя', en: 'Limit' } },
    { label: '\\sum\\limits_{i=1}^{n}', ins: '\\sum_{i=1}^{n}#0', name: { uk: 'Сума', en: 'Sum' } },
    { label: '\\left(\\begin{smallmatrix}a&b\\\\c&d\\end{smallmatrix}\\right)', ins: '\\begin{pmatrix}#?&#?\\\\#?&#?\\end{pmatrix}', name: { uk: 'Матриця 2×2', en: 'Matrix 2×2' } },
    { label: '\\left(\\begin{smallmatrix}a&b&c\\\\d&e&f\\\\g&h&i\\end{smallmatrix}\\right)', ins: '\\begin{pmatrix}#?&#?&#?\\\\#?&#?&#?\\\\#?&#?&#?\\end{pmatrix}', name: { uk: 'Матриця 3×3', en: 'Matrix 3×3' } },
    { label: '\\begin{cases}\\cdot\\\\\\cdot\\end{cases}', ins: '\\begin{cases}#?\\\\#?\\end{cases}', name: { uk: 'Система рівнянь', en: 'System of equations' } },
    { label: '\\left|\\begin{smallmatrix}a&b\\\\c&d\\end{smallmatrix}\\right|', ins: '\\begin{vmatrix}#?&#?\\\\#?&#?\\end{vmatrix}', name: { uk: 'Визначник', en: 'Determinant' } },
  ];

  let mfEl = $state<HTMLElement | null>(null);
  let loaded = $state(false);
  let mf: MFE | null = null;
  let ready = $state(false);
  let value = $state(latex);
  let msg = $state('');
  let displayStyle = $state(true);
  let scale = $state(2);
  let list = $state<string[]>([]);
  let katex: typeof import('katex').default | null = null;
  let toMathMl: ((s: string) => string) | null = null;
  let labels = $state<string[]>([]);
  let savedHtml = $state<string[]>([]);

  onMount(async () => {
    const [ml, k] = await Promise.all([import('mathlive'), import('katex'), import('mathlive/fonts.css')]);
    katex = k.default;
    ml.MathfieldElement.fontsDirectory = null;
    ml.MathfieldElement.soundsDirectory = null;
    toMathMl = ml.convertLatexToMathMl;
    loaded = true;
    await tick();
    const el = mfEl as unknown as MFE;
    el.mathVirtualKeyboardPolicy = 'manual';
    el.smartFence = true;
    el.value = latex;
    el.addEventListener('input', () => { value = el.getValue('latex'); });
    mf = el;
    labels = TEMPLATES.map((t) => katex!.renderToString(t.label, { throwOnError: false }));
    list = load().formulas.slice();
    renderSaved();
    ready = true;
  });
  onDestroy(() => { if (typeof window !== 'undefined' && window.mathVirtualKeyboard?.visible) window.mathVirtualKeyboard.hide(); });

  function renderSaved() {
    savedHtml = list.map((s) => katex ? katex.renderToString(s, { throwOnError: false, displayMode: false }) : s);
  }

  function insert(t: string) {
    if (!mf) return;
    mf.focus();
    mf.insert(t, { selectionMode: 'placeholder', format: 'latex' });
    value = mf.getValue('latex');
  }

  /** LaTeX for export: empty template slots removed. */
  const out = () => value.replace(/\\placeholder(?:\[[^\]]*\])?\{[^}]*\}/g, '').trim();
  /** Well-formed MathML (numeric entities only, no bare text between elements) — Word's equation import is a strict XML parser. */
  const mathml = () => wrapMath(toMathMl ? toMathMl(out()) : '');

  async function copyText(text: string, html?: string) {
    try {
      if (html && 'ClipboardItem' in window) {
        await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([text], { type: 'text/plain' }), 'text/html': new Blob([html], { type: 'text/html' }) })]);
      } else await navigator.clipboard.writeText(text);
      msg = T.copied; toolUsed();
    } catch { try { await navigator.clipboard.writeText(text); msg = T.copied; toolUsed(); } catch { msg = ''; } }
  }

  function setLatex(s: string) {
    value = s;
    if (mf) mf.setValue(s, { silenceNotifications: true });
  }

  function doSave() {
    const s = out();
    if (!s) return;
    const p = load();
    const rest = p.formulas.filter((x) => x !== s);
    if (rest.length >= 200) { msg = T.full; return; }
    p.formulas = [s, ...rest].slice(0, 200);
    save(p, 'formula');
    list = p.formulas.slice(); renderSaved();
    msg = T.savedOk; toolUsed();
  }
  function del(i: number) {
    const p = load();
    const s = list[i];
    p.formulas = p.formulas.filter((x) => x !== s);
    save(p, 'formula');
    list = p.formulas.slice(); renderSaved();
  }

  // ---------- PNG export (KaTeX HTML → SVG foreignObject → canvas; the SVG itself is never saved) ----------
  const fontCache = new Map<string, string>();
  async function toDataUrl(url: string): Promise<string> {
    if (fontCache.has(url)) return fontCache.get(url)!;
    const b = await (await fetch(url)).blob();
    const d = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(b); });
    fontCache.set(url, d);
    return d;
  }

  /** KaTeX CSS from the page plus @font-face rules (as data URLs) for the fonts the formula uses. */
  async function exportCss(el: HTMLElement): Promise<string> {
    const used = new Set<string>();
    el.querySelectorAll<HTMLElement>('*').forEach((n) => {
      const cs = getComputedStyle(n);
      const fam = cs.fontFamily.split(',')[0]!.replace(/["']/g, '').trim();
      if (fam.startsWith('KaTeX')) used.add(`${fam}|${cs.fontStyle === 'italic' ? 'italic' : 'normal'}|${+cs.fontWeight >= 600 ? 'bold' : 'normal'}`);
    });
    let rules = '';
    const faces: string[] = [];
    const seen = new Set<string>();
    for (const sheet of Array.from(document.styleSheets)) {
      let cssRules: CSSRuleList;
      try { cssRules = sheet.cssRules; } catch { continue; }
      for (const r of Array.from(cssRules)) {
        if (r instanceof CSSFontFaceRule) {
          const fam = r.style.getPropertyValue('font-family').replace(/["']/g, '').trim();
          const st = r.style.getPropertyValue('font-style') || 'normal';
          const wt = /700|bold/.test(r.style.getPropertyValue('font-weight')) ? 'bold' : 'normal';
          const k = `${fam}|${st}|${wt}`;
          if (!used.has(k) || seen.has(k)) continue;
          const m = /url\(["']?([^"')]+\.woff2)["']?\)/.exec(r.style.getPropertyValue('src'));
          if (!m) continue;
          seen.add(k);
          const url = new URL(m[1]!, sheet.href ?? location.href).href;
          try { faces.push(`@font-face{font-family:${fam};font-style:${st};font-weight:${wt === 'bold' ? 700 : 400};src:url(${await toDataUrl(url)}) format("woff2")}`); } catch { /* skip */ }
        } else if (r instanceof CSSStyleRule && r.selectorText.includes('.katex')) rules += r.cssText;
      }
    }
    return faces.join('') + rules;
  }

  async function buildSvg(): Promise<{ svg: string; w: number; h: number }> {
    if (!katex) throw new Error('katex');
    const box = document.createElement('div');
    box.style.cssText = 'position:absolute;left:-9999px;top:0;color:#000;font-size:28px;padding:8px;display:inline-block;';
    box.innerHTML = katex.renderToString(displayStyle ? `\\displaystyle ${out()}` : out(), { displayMode: false, throwOnError: false, output: 'html' });
    document.body.appendChild(box);
    const r = box.getBoundingClientRect();
    const w = Math.ceil(r.width), h = Math.ceil(r.height);
    const css = await exportCss(box);
    const inner = box.innerHTML;
    box.remove();
    const xhtml = new XMLSerializer().serializeToString(Object.assign(document.createElement('div'), { innerHTML: inner }));
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><foreignObject x="0" y="0" width="${w}" height="${h}"><div xmlns="http://www.w3.org/1999/xhtml" style="color:#000;font-size:28px;padding:8px;line-height:1.2;display:inline-block;white-space:nowrap"><style>${css.replace(/</g, '\\3c ')}</style>${xhtml.replace(/^<div xmlns="http:\/\/www.w3.org\/1999\/xhtml">|<\/div>$/g, '')}</div></foreignObject></svg>`;
    return { svg, w, h };
  }

  function download(blob: Blob, name: string) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  async function dlPng() {
    try {
      const { svg, w, h } = await buildSvg();
      const img = new Image();
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
      await img.decode();
      const k = scale, c = document.createElement('canvas');
      c.width = w * k; c.height = h * k;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise<Blob | null>((res) => { try { c.toBlob(res, 'image/png'); } catch { res(null); } });
      if (!blob) { msg = T.pngFail; return; }
      download(blob, 'formula.png'); toolUsed();
    } catch { msg = T.pngFail; }
  }
</script>

<div class="fx">
  <div class="tpl" role="toolbar" aria-label={T.templates}>
    {#each TEMPLATES as t, i}
      <button type="button" title={t.name[lang]} aria-label={t.name[lang]} onclick={() => insert(t.ins)} disabled={!ready}>
        {#if labels[i]}{@html labels[i]}{:else}{t.name[lang]}{/if}
      </button>
    {/each}
  </div>

  <div class="field">
    {#if loaded}<math-field bind:this={mfEl} aria-label={T.field}></math-field>{/if}
    {#if !ready}<span class="muted">{T.loading}</span>{/if}
  </div>

  <div class="row bar">
    <button type="button" onclick={() => setLatex('')} disabled={!ready}>{T.clear}</button>
    <button type="button" class="primary" onclick={doSave} disabled={!ready || !value.trim()}>{T.save}</button>
  </div>

  <label class="lx">{T.edit}
    <textarea rows="2" spellcheck="false" value={value} oninput={(e) => setLatex((e.currentTarget as HTMLTextAreaElement).value)}></textarea>
  </label>

  <div class="row bar">
    <button type="button" onclick={() => copyText(out())} disabled={!ready}>{T.copyLatex}</button>
    <button type="button" onclick={() => copyText(mathml(), mathml())} disabled={!ready}>{T.copyMml}</button>
    <span class="muted st" role="status" aria-live="polite">{msg}</span>
  </div>
  <div class="row bar png">
    <button type="button" onclick={dlPng} disabled={!ready}>↓ {T.png}</button>
    <label class="opt"><input type="checkbox" bind:checked={displayStyle} /> {T.display}</label>
    <label class="opt">{T.scale}
      <select bind:value={scale}>{#each [1, 2, 4] as k}<option value={k}>{k}×</option>{/each}</select>
    </label>
  </div>
  <p class="muted small">{T.wordHint}</p>

  <h4>{T.saved}</h4>
  {#if list.length}
    <ul class="saved">
      {#each list as s, i (s)}
        <li>
          <button type="button" class="f" onclick={() => setLatex(s)} title={T.use} aria-label="{T.use}: {s}">{@html savedHtml[i] ?? ''}</button>
          <button type="button" class="x" onclick={() => del(i)} aria-label="{T.del}: {s}">×</button>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="muted small">{T.empty}</p>
  {/if}
</div>

<style>
  .fx { margin: 0.5rem 0; }
  .tpl { display: flex; flex-wrap: wrap; gap: 0.3rem; margin-bottom: 0.5rem; }
  .tpl button { min-width: 2.6rem; min-height: 2.6rem; padding: 0.15rem 0.45rem; justify-content: center; font-size: 0.9rem; }
  .field { min-height: 3.4rem; border: 1px solid var(--line); border-radius: var(--radius); background: var(--bg); padding: 0.3rem; display: flex; align-items: center; }
  .field :global(math-field) {
    width: 100%; font-size: 1.6rem; background: transparent; color: var(--fg); border: 0; outline: none;
    --caret-color: var(--accent); --selection-background-color: color-mix(in srgb, var(--accent) 30%, transparent);
    --contains-highlight-background-color: color-mix(in srgb, var(--accent) 12%, transparent); --placeholder-color: var(--muted);
  }
  .field:focus-within { outline: 2px solid var(--accent); outline-offset: 2px; }
  .bar { margin-top: 0.5rem; }
  .st { font-size: 0.85rem; }
  .opt { display: inline-flex; align-items: center; gap: 0.35rem; font-size: 0.88rem; color: var(--muted); }
  .opt input[type='checkbox'] { width: 1.1rem; height: 1.1rem; accent-color: var(--accent); }
  .opt select { color: var(--fg); min-height: 2.2rem; }
  .lx { display: block; margin-top: 0.6rem; font-size: 0.85rem; color: var(--muted); }
  .lx textarea { display: block; width: 100%; margin-top: 0.2rem; color: var(--fg); }
  .small { font-size: 0.82rem; margin: 0.35rem 0; }
  h4 { margin: 1.1rem 0 0.3rem; font-size: 1rem; }
  .saved { list-style: none; padding: 0; margin: 0; }
  .saved li { display: flex; gap: 0.4rem; align-items: stretch; margin: 0.3rem 0; }
  .saved .f { flex: 1; justify-content: flex-start; overflow-x: auto; background: var(--bg); min-width: 0; }
  .saved .x { min-width: 2.4rem; justify-content: center; }
</style>
