import { describe, it, expect } from 'vitest';
import { TEMPLATES, defaults, blocks, toText, toWordHtml, toPreviewHtml, placeholder } from '../../src/tools/ukr/templates';

describe('document templates', () => {
  it('has the required templates', () => {
    const ids = TEMPLATES.map((t) => t.id);
    for (const id of ['zayava-leave', 'zayava-retake', 'zayava-transfer', 'sluzhbova', 'poiasniuvalna', 'protokol', 'vytiah', 'avtobiohrafiia', 'rezume', 'dovidka', 'kharakterystyka'])
      expect(ids).toContain(id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  for (const t of TEMPLATES) {
    describe(t.id, () => {
      it('renders every field when filled', () => {
        const vals = Object.fromEntries(t.fields.map((f) => [f.key, f.options ? f.options[1] ?? f.options[0]! : `ЗНАЧЕННЯ-${f.key}`]));
        const bs = blocks(t, vals);
        const text = toText(bs), html = toWordHtml(bs), prev = toPreviewHtml(bs);
        for (const f of t.fields) {
          const v = vals[f.key]!;
          expect(text, `${t.id}.${f.key} in text`).toContain(v);
          expect(html, `${t.id}.${f.key} in html`).toContain(v);
          expect(prev, `${t.id}.${f.key} in preview`).toContain(v);
        }
        expect(text).not.toMatch(/\[[^\]]+\]/);
        expect(html).not.toMatch(/\[[^\]]+\]/);
        expect(prev).not.toContain('class="ph"');
      });
      it('defaults contain no placeholders and no raw field keys', () => {
        const text = toText(blocks(t, defaults(t)));
        expect(text).not.toMatch(/\[[^\]]+\]/);
        for (const f of t.fields) expect(text).not.toContain(`{${f.key}}`);
      });
      it('shows a placeholder for an empty required field and drops empty optional ones', () => {
        for (const f of t.fields) {
          const vals = { ...defaults(t), [f.key]: '' };
          const text = toText(blocks(t, vals));
          if (f.optional) expect(text).not.toContain(placeholder(f));
          else expect(text, `${t.id}.${f.key}`).toContain(placeholder(f));
        }
      });
      it('every field has labels in both languages', () => {
        for (const f of t.fields) { expect(f.label.uk).toBeTruthy(); expect(f.label.en).toBeTruthy(); }
      });
    });
  }

  it('escapes HTML in values', () => {
    const t = TEMPLATES[0]!;
    const html = toWordHtml(blocks(t, { ...defaults(t), text: '<b>x</b> & y' }));
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt; &amp; y');
  });

  it('places the addressee at the right and the date with signature on one line (заява)', () => {
    const t = TEMPLATES.find((x) => x.id === 'zayava-leave')!;
    const bs = blocks(t, defaults(t));
    expect(bs[0]).toMatchObject({ k: 'right' });
    expect(bs.find((b) => b.k === 'center')).toMatchObject({ text: 'ЗАЯВА' });
    expect(bs[bs.length - 1]).toMatchObject({ k: 'pair', left: '05.12.2026' });
    const html = toWordHtml(bs);
    expect(html).toContain("font-family:'Times New Roman'");
    expect(html).toContain('font-size:14pt');
    expect(html).toContain('margin-left:9cm');
  });

  it('numbers the heard item in an extract from minutes', () => {
    const t = TEMPLATES.find((x) => x.id === 'vytiah')!;
    expect(toText(blocks(t, defaults(t)))).toContain('2. СЛУХАЛИ:');
    expect(toText(blocks(t, defaults(t)))).toContain('Згідно з оригіналом');
  });
});
