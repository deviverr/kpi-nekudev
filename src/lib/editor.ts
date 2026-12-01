import { EditorView, basicSetup } from 'codemirror';
import { EditorState, type Extension } from '@codemirror/state';
import { keymap, Decoration, type DecorationSet } from '@codemirror/view';
import { StateField, StateEffect } from '@codemirror/state';
import { indentWithTab } from '@codemirror/commands';
import { cpp } from '@codemirror/lang-cpp';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';

const theme = EditorView.theme({
  '&': { backgroundColor: 'var(--code-bg)', color: 'var(--fg)', fontSize: '14px', border: '1px solid var(--line)', borderRadius: 'var(--radius)' },
  '.cm-content': { fontFamily: 'var(--mono)', caretColor: 'var(--accent)' },
  '.cm-gutters': { backgroundColor: 'var(--code-bg)', color: 'var(--muted)', border: 'none' },
  '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'color-mix(in srgb, var(--fg) 5%, transparent)' },
  '&.cm-focused': { outline: '2px solid var(--accent)', outlineOffset: '1px' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection': { backgroundColor: 'color-mix(in srgb, var(--accent) 30%, transparent) !important' },
  '.cm-scroller': { lineHeight: '1.5' },
  '.cm-errline': { backgroundColor: 'color-mix(in srgb, var(--bad) 18%, transparent)' },
});

const hl = HighlightStyle.define([
  { tag: [t.keyword, t.controlKeyword, t.modifier], color: 'var(--hl-kw, #c792ea)' },
  { tag: [t.typeName, t.standard(t.typeName)], color: 'var(--hl-type, #82aaff)' },
  { tag: [t.string, t.character], color: 'var(--hl-str, #c3e88d)' },
  { tag: [t.number, t.bool], color: 'var(--hl-num, #f78c6c)' },
  { tag: [t.comment, t.lineComment, t.blockComment], color: 'var(--muted)', fontStyle: 'italic' },
  { tag: [t.processingInstruction, t.meta], color: 'var(--hl-pre, #89ddff)' },
  { tag: [t.function(t.variableName)], color: 'var(--hl-fn, #ffcb6b)' },
]);

export function createEditor(parent: HTMLElement, doc: string, onChange: (s: string) => void, label: string, extra: Extension[] = []) {
  return new EditorView({
    parent,
    state: EditorState.create({
      doc,
      extensions: [
        basicSetup,
        keymap.of([indentWithTab]),
        cpp(),
        theme,
        syntaxHighlighting(hl),
        EditorView.contentAttributes.of({ 'aria-label': label }),
        EditorView.updateListener.of((u) => { if (u.docChanged) onChange(u.state.doc.toString()); }),
        ...extra,
      ],
    }),
  });
}

/** Highlights given (1-based) line numbers with the .cm-errline class. */
export function errorLines() {
  const setLines = StateEffect.define<number[]>();
  const field = StateField.define<DecorationSet>({
    create: () => Decoration.none,
    update(deco, tr) {
      for (const e of tr.effects) if (e.is(setLines)) {
        const marks = e.value.filter((n) => n >= 1 && n <= tr.state.doc.lines).sort((a, b) => a - b)
          .map((n) => Decoration.line({ class: 'cm-errline' }).range(tr.state.doc.line(n).from));
        return Decoration.set(marks, true);
      }
      return tr.docChanged ? Decoration.none : deco.map(tr.changes);
    },
    provide: (f) => EditorView.decorations.from(f),
  });
  return {
    extension: field,
    set: (view: EditorView, lines: number[]) => view.dispatch({ effects: setLines.of(lines) }),
  };
}
