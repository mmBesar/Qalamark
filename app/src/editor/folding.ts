// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 mmBesar
//
// Folding in Live preview and Reading: an arrow beside every heading and every bullet that has others beneath it
// (the Markdown parser knows which lines can fold), commands to fold or unfold everything or down to a heading level,
// and a short record of what is folded so a note opens the way it was left.

import { foldable, foldedRanges, foldEffect, foldGutter, unfoldEffect } from '@codemirror/language';
import type { Extension } from '@codemirror/state';
import { EditorView, type ViewUpdate } from '@codemirror/view';

/** One folded section: the text of its first line, and which of the identical lines that is (the 0th, 1st, …). */
export interface FoldMemo { t: string; n: number }

const CHEVRON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';

/** The arrows. How they show (when the pointer is near, always, never) is the page's data-fold-arrows setting, in CSS. */
export const foldArrows: Extension = foldGutter({
  markerDOM(open) {
    const b = document.createElement('span');
    b.className = 'qm-fold' + (open ? '' : ' folded');
    b.innerHTML = CHEVRON;
    b.title = open ? '' : '';
    return b;
  },
});

/** Every line that opens a fold (a heading, or a bullet with others beneath it), with the range it would hide. */
function foldables(view: EditorView, accept: (text: string) => boolean = () => true) {
  const out: Array<{ from: number; to: number }> = [];
  const { doc } = view.state;
  for (let i = 1; i <= doc.lines; i++) {
    const line = doc.line(i);
    if (!accept(line.text)) continue;
    const r = foldable(view.state, line.from, line.to);
    if (r) out.push(r);
  }
  return out;
}

export function foldAll(view: EditorView): void {
  const effects = foldables(view).map((r) => foldEffect.of(r));
  if (effects.length) view.dispatch({ effects });
}

export function unfoldAll(view: EditorView): void {
  const effects: ReturnType<typeof unfoldEffect.of>[] = [];
  foldedRanges(view.state).between(0, view.state.doc.length, (from, to) => void effects.push(unfoldEffect.of({ from, to })));
  if (effects.length) view.dispatch({ effects });
}

/** Fold every section of heading level `level` (1 = the biggest); what is inside them goes with them. */
export function foldLevel(view: EditorView, level: number): void {
  unfoldAll(view);
  const re = new RegExp(`^#{${level}}\\s`);
  const effects = foldables(view, (t) => re.test(t)).map((r) => foldEffect.of(r));
  if (effects.length) view.dispatch({ effects });
}

/** What is folded right now, in a form that survives edits elsewhere in the note. */
export function foldsOf(view: EditorView): FoldMemo[] {
  const { doc } = view.state;
  const seen = new Map<string, number>();
  const starts = new Set<number>();
  foldedRanges(view.state).between(0, doc.length, (from) => void starts.add(doc.lineAt(from).number));
  const out: FoldMemo[] = [];
  for (let i = 1; i <= doc.lines; i++) {
    const t = doc.line(i).text;
    const n = seen.get(t) ?? 0;
    seen.set(t, n + 1);
    if (starts.has(i)) out.push({ t, n });
  }
  return out;
}

/** Fold again what was folded: lines are found by their text (the same text twice: by order). */
export function restoreFolds(view: EditorView, memo: FoldMemo[]): number {
  const { doc } = view.state;
  const want = new Map<string, Set<number>>();
  for (const m of memo) (want.get(m.t) ?? want.set(m.t, new Set()).get(m.t)!).add(m.n);
  const seen = new Map<string, number>();
  const effects: ReturnType<typeof foldEffect.of>[] = [];
  for (let i = 1; i <= doc.lines; i++) {
    const line = doc.line(i);
    const n = seen.get(line.text) ?? 0;
    seen.set(line.text, n + 1);
    if (!want.get(line.text)?.has(n)) continue;
    const r = foldable(view.state, line.from, line.to);
    if (r) effects.push(foldEffect.of(r));
  }
  if (effects.length) view.dispatch({ effects });
  return effects.length;
}

/** Calls back whenever something is folded or unfolded. */
export function onFoldChange(cb: (view: EditorView) => void): Extension {
  return EditorView.updateListener.of((u: ViewUpdate) => {
    if (u.transactions.some((tr) => tr.effects.some((e) => e.is(foldEffect) || e.is(unfoldEffect)))) cb(u.view);
  });
}
