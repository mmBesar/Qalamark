// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 mmBesar
//
// Which way a line of text runs. By default every line follows its first letter (Arabic lines run right to left).
// Two things override that: lines that start like a time (00:12:30.500 …), which stay left to right whatever
// comes after them (a setting), and a direction mark at the start of a line, set by hand ("Text direction").
// The mark is an invisible character (LRM or RLM), placed after any list or heading sign so Markdown still reads the line.

import { StateEffect } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';

export const LRM = '‎';
export const RLM = '‏';
export type Dir = 'auto' | 'ltr' | 'rtl';

/** The signs a line may start with before its text: indentation, quote, heading, bullet or number, task box. */
const PREFIX = /^(?:\s*(?:#{1,6}[ \t]+|>[ \t]*|(?:[-*+]|\d+[.)])[ \t]+(?:\[[ xX]\][ \t]+)?))*[ \t]*/;
const STAMP = /^\s*(?:[-*+]\s+)?\[?\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d+)?\]?(?=\s|$|[-–—)])/;

export let stampsLtr = true;
export const setStampsLtr = (v: boolean): void => { stampsLtr = v; };
/** Tell the editor to read the directions again (after the setting changes). */
export const redirect = StateEffect.define<null>();
export const refreshDirections = (view: EditorView): void => view.dispatch({ effects: redirect.of(null) });

/** Where the direction mark of a line sits (after the signs). */
export const markAt = (text: string): number => PREFIX.exec(text)![0].length;

/** The direction a line asks for by its own marks: 'ltr', 'rtl', or null to follow the text. */
export function forced(text: string): 'ltr' | 'rtl' | null {
  const c = text[markAt(text)];
  if (c === LRM) return 'ltr';
  if (c === RLM) return 'rtl';
  if (stampsLtr && STAMP.test(text)) return 'ltr';
  return null;
}

/** Set the direction of the selected lines: 'auto' takes the marks off. */
export function setDirection(view: EditorView, dir: Dir): void {
  const { state } = view;
  const done = new Set<number>();
  const changes: Array<{ from: number; to: number; insert: string }> = [];
  for (const r of state.selection.ranges) {
    const a = state.doc.lineAt(r.from).number;
    const b = state.doc.lineAt(r.to).number;
    for (let n = a; n <= b; n++) {
      if (done.has(n)) continue;
      done.add(n);
      const l = state.doc.line(n);
      if (l.text.trim() === '') continue;
      const at = l.from + markAt(l.text);
      const has = l.text[markAt(l.text)] === LRM || l.text[markAt(l.text)] === RLM;
      const mark = dir === 'ltr' ? LRM : dir === 'rtl' ? RLM : '';
      if (has) changes.push({ from: at, to: at + 1, insert: mark });
      else if (mark) changes.push({ from: at, to: at, insert: mark });
    }
  }
  if (changes.length) view.dispatch({ changes, userEvent: 'input.format' });
}
