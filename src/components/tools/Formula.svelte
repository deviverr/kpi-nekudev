<!--
  Visual formula editor (MathLive) with LaTeX / MathML (Word) copy, PNG download (display or inline style,
  1×/2×/4× scale, white background, KaTeX fonts embedded so the PNG matches the preview) and a saved list. There is no SVG export: an SVG of HTML+CSS formulas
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
    // typing like in Word's equation editor: 'sqrt' → √, '/' → fraction (MathLive's default keybinding,
    // insert \frac{#@}{#?}), x^2 leaves the exponent after a digit. Keep the default inline shortcuts
    // (sqrt, pi, alpha, …) and make sure the root shortcuts are there; no timeout, so slow typing works.
    el.smartMode = false;
    el.smartSuperscript = true;
    el.inlineShortcutTimeout = 0;
    el.inlineShortcuts = { ...el.inlineShortcuts, sqrt: '\\sqrt{#?}', cbrt: '\\sqrt[3]{#?}' };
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
  // An SVG drawn as an image cannot load anything: every KaTeX font the formula uses is fetched from the
  // bundled KaTeX package (not from page stylesheets, which may be unreadable) and inlined as a data URL,
  // the KaTeX CSS is inlined from the package too, and the document fonts are awaited before measuring.
  type FontKey = `${string}|${'normal' | 'italic'}|${'normal' | 'bold'}`;
  const FONT_FILES: Record<FontKey, () => Promise<{ default: string }>> = {
    'KaTeX_AMS|normal|normal': () => import('katex/dist/fonts/KaTeX_AMS-Regular.woff2?url'),
    'KaTeX_Caligraphic|normal|bold': () => import('katex/dist/fonts/KaTeX_Caligraphic-Bold.woff2?url'),
    'KaTeX_Caligraphic|normal|normal': () => import('katex/dist/fonts/KaTeX_Caligraphic-Regular.woff2?url'),
    'KaTeX_Fraktur|normal|bold': () => import('katex/dist/fonts/KaTeX_Fraktur-Bold.woff2?url'),
    'KaTeX_Fraktur|normal|normal': () => import('katex/dist/fonts/KaTeX_Fraktur-Regular.woff2?url'),
    'KaTeX_Main|normal|bold': () => import('katex/dist/fonts/KaTeX_Main-Bold.woff2?url'),
    'KaTeX_Main|italic|bold': () => import('katex/dist/fonts/KaTeX_Main-BoldItalic.woff2?url'),
    'KaTeX_Main|italic|normal': () => import('katex/dist/fonts/KaTeX_Main-Italic.woff2?url'),
    'KaTeX_Main|normal|normal': () => import('katex/dist/fonts/KaTeX_Main-Regular.woff2?url'),
    'KaTeX_Math|italic|bold': () => import('katex/dist/fonts/KaTeX_Math-BoldItalic.woff2?url'),
    'KaTeX_Math|italic|normal': () => import('katex/dist/fonts/KaTeX_Math-Italic.woff2?url'),
    'KaTeX_SansSerif|normal|bold': () => import('katex/dist/fonts/KaTeX_SansSerif-Bold.woff2?url'),
    'KaTeX_SansSerif|italic|normal': () => import('katex/dist/fonts/KaTeX_SansSerif-Italic.woff2?url'),
    'KaTeX_SansSerif|normal|normal': () => import('katex/dist/fonts/KaTeX_SansSerif-Regular.woff2?url'),
    'KaTeX_Script|normal|normal': () => import('katex/dist/fonts/KaTeX_Script-Regular.woff2?url'),
    'KaTeX_Size1|normal|normal': () => import('katex/dist/fonts/KaTeX_Size1-Regular.woff2?url'),
    'KaTeX_Size2|normal|normal': () => import('katex/dist/fonts/KaTeX_Size2-Regular.woff2?url'),
    'KaTeX_Size3|normal|normal': () => import('katex/dist/fonts/KaTeX_Size3-Regular.woff2?url'),
    'KaTeX_Size4|normal|normal': () => import('katex/dist/fonts/KaTeX_Size4-Regular.woff2?url'),
    'KaTeX_Typewriter|normal|normal': () => import('katex/dist/fonts/KaTeX_Typewriter-Regular.woff2?url'),
  };
  const fontCache = new Map<string, string>();
  async function toDataUrl(url: string): Promise<string> {
    if (fontCache.has(url)) return fontCache.get(url)!;
    const b = await (await fetch(url)).blob();
    const d = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).replace(/^data:[^;,]*/, 'data:font/woff2')); r.onerror = rej; r.readAsDataURL(b); });
    fontCache.set(url, d);
    return d;
  }
  let katexCss = '';

  /** KaTeX fonts (family|style|weight) used by the rendered formula, KaTeX_Main always included. */
  function usedFonts(el: HTMLElement): FontKey[] {
    const used = new Set<FontKey>(['KaTeX_Main|normal|normal']);
    el.querySelectorAll<HTMLElement>('*').forEach((n) => {
      const cs = getComputedStyle(n);
      const fam = cs.fontFamily.split(',')[0]!.replace(/["']/g, '').trim();
      const k = `${fam}|${cs.fontStyle === 'italic' ? 'italic' : 'normal'}|${+cs.fontWeight >= 600 ? 'bold' : 'normal'}` as FontKey;
      if (k in FONT_FILES) used.add(k);
    });
    return [...used];
  }

  /** @font-face rules with data URLs plus the KaTeX CSS without its own (relative, unloadable) @font-face rules. */
  async function exportCss(keys: FontKey[]): Promise<string> {
    if (!katexCss) katexCss = (await import('katex/dist/katex.min.css?raw')).default.replace(/@font-face\{[^}]*\}/g, '');
    const faces = await Promise.all(keys.map(async (k) => {
      const [fam, st, wt] = k.split('|') as [string, string, string];
      const url = (await FONT_FILES[k]!()).default;
      return `@font-face{font-family:${fam};font-style:${st};font-weight:${wt === 'bold' ? 700 : 400};src:url(${await toDataUrl(url)}) format("woff2")}`;
    }));
    return faces.join('') + katexCss;
  }

  async function buildSvg(): Promise<{ svg: string; w: number; h: number }> {
    if (!katex) throw new Error('katex');
    const html = katex.renderToString(displayStyle ? `\\displaystyle ${out()}` : out(), { displayMode: false, throwOnError: false, output: 'html' });
    const box = document.createElement('div');
    box.style.cssText = 'position:absolute;left:-9999px;top:0;color:#000;font-size:28px;padding:8px;line-height:1.2;display:inline-block;white-space:nowrap;';
    box.innerHTML = html;
    document.body.appendChild(box);
    const keys = usedFonts(box);
    // the document must have the same fonts loaded, or the measured size belongs to a fallback font
    await Promise.all(keys.map((k) => { const [fam, st, wt] = k.split('|'); return document.fonts.load(`${st} ${wt === 'bold' ? 700 : 400} 28px ${fam}`).catch(() => []); }));
    await document.fonts.ready;
    const r = box.getBoundingClientRect();
    const w = Math.ceil(r.width), h = Math.ceil(r.height);
    box.remove();
    const css = await exportCss(keys);
    const xhtml = new XMLSerializer().serializeToString(Object.assign(document.createElement('div'), { innerHTML: html }));
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><foreignObject x="0" y="0" width="${w}" height="${h}"><div xmlns="http://www.w3.org/1999/xhtml" style="color:#000;font-size:28px;padding:8px;line-height:1.2;display:inline-block;white-space:nowrap"><style>${css.replace(/</g, '\\3c ')}</style>${xhtml.replace(/^<div xmlns="http:\/\/www.w3.org\/1999\/xhtml">|<\/div>$/g, '')}</div></foreignObject></svg>`;
    return { svg, w, h };
  }

  /** PNG data of the current formula (also used for the visual check in the browser). */
  async function renderPng(): Promise<HTMLCanvasElement> {
    const { svg, w, h } = await buildSvg();
    const img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    await img.decode();
    const k = scale, c = document.createElement('canvas');
    c.width = w * k; c.height = h * k;
    const ctx = c.getContext('2d')!;
    const paint = () => { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height); };
    // some engines (Safari) apply the embedded fonts of an SVG image only after its first paint: paint, wait, paint again
    paint();
    await new Promise((res) => requestAnimationFrame(() => setTimeout(res, 120)));
    paint();
    return c;
  }

  function download(blob: Blob, name: string) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  async function dlPng() {
    try {
      const c = await renderPng();
      const blob = await new Promise<Blob | null>((res) => { try { c.toBlob(res, 'image/png'); } catch { res(null); } });
      if (!blob) { msg = T.pngFail; return; }
      const d = new Date(), p2 = (n: number) => String(n).padStart(2, '0');
      download(blob, `formula-${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}.png`); toolUsed();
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
