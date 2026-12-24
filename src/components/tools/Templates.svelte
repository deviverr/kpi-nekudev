<!--
  Business document templates (id `templates`), layout per ДСТУ 4163:2020 conventions.
  Props:
    lang: 'uk' | 'en'
    template?: string   zayava-leave | zayava-retake | zayava-transfer | sluzhbova | poiasniuvalna | protokol |
                        vytiah | avtobiohrafiia | rezume | dovidka | kharakterystyka   (default zayava-leave)
  Copy for Word puts text/html + text/plain on the clipboard; Print prints only the sheet.
-->
<script lang="ts">
  import { TEMPLATES, templateById, defaults, blocks, toWordHtml, toPreviewHtml, toText, type Template } from '../../tools/ukr/templates';
  import { toolUsed } from '../../lib/progress';

  let { lang, template = 'zayava-leave' }: { lang: 'uk' | 'en'; template?: string } = $props();

  const T = {
    uk: {
      doc: 'Документ', notes: 'Пояснення до реквізитів', word: 'Копіювати для Word', text: 'Копіювати текст', print: 'Друкувати',
      reset: 'Скинути', copied: 'Скопійовано.', failed: 'Не вдалося скопіювати: виділіть аркуш і натисніть Ctrl+C.', preview: 'Попередній перегляд (А4)',
      optional: 'необов’язково', fields: 'Реквізити',
    },
    en: {
      doc: 'Document', notes: 'Notes on each field', word: 'Copy for Word', text: 'Copy plain text', print: 'Print',
      reset: 'Reset', copied: 'Copied.', failed: 'Copy failed: select the sheet and press Ctrl+C.', preview: 'Preview (A4)',
      optional: 'optional', fields: 'Fields',
    },
  }[lang];

  let tid = $state(templateById(template) ? template : TEMPLATES[0]!.id);
  const tpl = $derived<Template>(templateById(tid) ?? TEMPLATES[0]!);
  let values = $state<Record<string, string>>(defaults(templateById(template) ?? TEMPLATES[0]!));
  let showNotes = $state(true);
  let status = $state('');
  let used = false;

  const bs = $derived(blocks(tpl, values, 'uk'));
  const preview = $derived(toPreviewHtml(bs));

  function pick() { values = defaults(tpl); status = ''; }
  function reset() { values = defaults(tpl); status = ''; }
  function mark() { if (!used) { used = true; toolUsed(); } }

  async function copyWord() {
    const html = toWordHtml(bs), text = toText(bs);
    try {
      if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) throw new Error('no clipboard');
      await navigator.clipboard.write([new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([text], { type: 'text/plain' }),
      })]);
      status = T.copied; mark();
    } catch {
      // fallback: copy a hidden rich-text selection
      const div = document.createElement('div');
      div.contentEditable = 'true';
      div.style.position = 'fixed'; div.style.left = '-9999px';
      div.innerHTML = html;
      document.body.appendChild(div);
      const r = document.createRange(); r.selectNodeContents(div);
      const s = getSelection(); s?.removeAllRanges(); s?.addRange(r);
      let ok: boolean;
      try { ok = document.execCommand('copy'); } catch { ok = false; }
      s?.removeAllRanges(); div.remove();
      status = ok ? T.copied : T.failed;
      if (ok) mark();
    }
  }
  async function copyText() {
    try { await navigator.clipboard.writeText(toText(bs)); status = T.copied; mark(); }
    catch { status = T.failed; }
  }
  function print() {
    mark();
    // Only the "Print" button prints the sheet alone; Ctrl+P keeps the whole page.
    document.documentElement.classList.add('print-sheet');
    addEventListener('afterprint', () => document.documentElement.classList.remove('print-sheet'), { once: true });
    window.print();
  }
</script>

<div class="tpl">
  <div class="row">
    <label class="lbl">{T.doc}
      <select bind:value={tid} onchange={pick}>
        {#each TEMPLATES as t}<option value={t.id}>{t.name[lang]}</option>{/each}
      </select>
    </label>
    <label class="chk"><input type="checkbox" bind:checked={showNotes} /> {T.notes}</label>
  </div>

  <div class="grid">
    <fieldset class="fields">
      <legend class="sr-only">{T.fields}</legend>
      {#each tpl.fields as fl (tpl.id + fl.key)}
        <div class="field">
          <label for={`tf-${fl.key}`}>{fl.label[lang]}{#if fl.optional} <span class="muted">({T.optional})</span>{/if}</label>
          {#if fl.options}
            <select id={`tf-${fl.key}`} bind:value={values[fl.key]}>
              {#each fl.options as o}<option value={o}>{o}</option>{/each}
            </select>
          {:else if fl.multiline}
            <textarea id={`tf-${fl.key}`} rows="4" bind:value={values[fl.key]} lang="uk"></textarea>
          {:else}
            <input id={`tf-${fl.key}`} bind:value={values[fl.key]} lang="uk" autocomplete="off" />
          {/if}
          {#if showNotes && fl.note}<p class="note">{fl.note[lang]}</p>{/if}
        </div>
      {/each}
    </fieldset>

    <div class="out">
      <div class="row bar">
        <button class="primary" onclick={copyWord}>{T.word}</button>
        <button onclick={copyText}>{T.text}</button>
        <button onclick={print}>{T.print}</button>
        <button onclick={reset}>{T.reset}</button>
        <span class="status" role="status" aria-live="polite">{status}</span>
      </div>
      <p class="muted small">{T.preview}</p>
      <div class="paper-wrap">
        <div class="sheet" lang="uk" aria-label={T.preview}>{@html preview}</div>
      </div>
    </div>
  </div>
</div>

<style>
  .tpl { margin: 1rem 0; }
  .lbl { display: flex; gap: 0.4rem; align-items: center; min-width: 0; max-width: 100%; }
  .lbl select { min-width: 0; flex: 0 1 auto; }
  .chk { display: flex; gap: 0.3rem; align-items: center; font-size: 0.9rem; }
  .grid { display: grid; gap: 1rem; margin-top: 0.8rem; }
  @media (min-width: 900px) { .grid { grid-template-columns: minmax(16rem, 1fr) minmax(0, 1.4fr); align-items: start; } }
  .fields { border: 0; padding: 0; margin: 0; min-width: 0; }
  .field { margin-bottom: 0.6rem; }
  .field label { display: block; font-size: 0.85rem; color: var(--muted); margin-bottom: 0.15rem; }
  .field input, .field select, .field textarea { width: 100%; }
  .field textarea { font-family: var(--sans); font-size: 0.95rem; }
  .note { font-size: 0.8rem; color: var(--muted); margin: 0.15rem 0 0; }
  .bar { margin-bottom: 0.3rem; }
  .status { font-size: 0.85rem; color: var(--muted); }
  .small { font-size: 0.8rem; margin: 0.2rem 0; }
  .paper-wrap { container-type: inline-size; max-width: 52rem; }
  /* A4 = 210 × 297 mm; margins ≈ 30 / 10 / 20 / 20 mm; 14 pt on a 210 mm sheet ≈ 2.35% of its width */
  .sheet {
    min-height: 141.4cqw; padding: 9.5cqw 4.8cqw 9.5cqw 14.3cqw;
    font-family: 'Times New Roman', Times, serif; font-size: 2.35cqw; line-height: 1.5;
    background: var(--bg); color: var(--fg); border: 1px solid var(--line); border-radius: 2px;
    overflow-wrap: anywhere;
  }
  .sheet :global(p) { margin: 0; }
  .sheet :global(.d-right) { margin-left: 42.9%; }
  .sheet :global(.d-center) { text-align: center; }
  .sheet :global(.d-space) { margin: 0.9em 0 0.4em; }
  .sheet :global(.d-strong) { font-weight: bold; }
  .sheet :global(.d-p) { text-indent: 1.25cm; text-indent: 7.4cqw; text-align: justify; }
  .sheet :global(.d-label) { margin-top: 0.4em; }
  .sheet :global(.d-gap) { height: 1.5em; }
  .sheet :global(.d-pair), .sheet :global(.d-sign) { display: flex; justify-content: space-between; gap: 1em; }
  .sheet :global(.d-sign > span:first-child) { flex: 0 1 45%; }
  .sheet :global(.d-sig) { color: var(--muted); }
  .sheet :global(.ph) { color: var(--bad); }

  @media print {
    :global(html.print-sheet body *) { visibility: hidden !important; }
    .sheet, .sheet :global(*) { visibility: visible !important; }
    .paper-wrap { container-type: normal; }
    :global(html.print-sheet) .sheet {
      position: absolute; left: 0; top: 0; width: 100%; min-height: 0; padding: 0; border: 0;
      font-size: 14pt; background: #fff; color: #000;
    }
    .sheet :global(.d-right) { margin-left: 9cm; }
    .sheet :global(.d-p) { text-indent: 1.25cm; }
    .sheet :global(.d-sig), .sheet :global(.ph) { color: #000; }
  }
</style>
