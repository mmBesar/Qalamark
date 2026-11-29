// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 mmBesar
//
// Text commands for the palette: sort lines, change case, tidy whitespace. They work on the selected lines, or on
// the whole note when nothing is selected. The transforms are plain functions so they can be tested by themselves.

import type { EditorView } from '@codemirror/view';

export type TextOp = 'sort-asc' | 'sort-desc' | 'reverse' | 'unique' | 'trim' | 'upper' | 'lower' | 'title';

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

export function transform(op: TextOp, text: string): string {
  switch (op) {
    case 'sort-asc': return text.split('\n').sort((a, b) => collator.compare(a, b)).join('\n');
    case 'sort-desc': return text.split('\n').sort((a, b) => collator.compare(b, a)).join('\n');
    case 'reverse': return text.split('\n').reverse().join('\n');
    case 'unique': {
      const seen = new Set<string>();
      return text.split('\n').filter((l) => (seen.has(l) ? false : (seen.add(l), true))).join('\n');
    }
    case 'trim': return text.split('\n').map((l) => l.replace(/[ \t]+$/, '')).join('\n');
    case 'upper': return text.toLocaleUpperCase();
    case 'lower': return text.toLocaleLowerCase();
    case 'title': return text.toLocaleLowerCase().replace(/(^|[\s(\["'-])(\p{L})/gu, (_m, a: string, b: string) => a + b.toLocaleUpperCase());
  }
}

const LINE_OPS: TextOp[] = ['sort-asc', 'sort-desc', 'reverse', 'unique', 'trim'];

export function runTextOp(view: EditorView, op: TextOp): void {
  const { state } = view;
  const sel = state.selection.main;
  let from = sel.from;
  let to = sel.to;
  if (sel.empty) { from = 0; to = state.doc.length; }
  else if (LINE_OPS.includes(op)) { from = state.doc.lineAt(from).from; to = state.doc.lineAt(to).to; }
  const text = state.doc.sliceString(from, to);
  const out = transform(op, text);
  if (out === text) return;
  view.dispatch({ changes: { from, to, insert: out }, selection: { anchor: from, head: from + out.length }, userEvent: 'input.format' });
}
