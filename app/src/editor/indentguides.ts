// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 mmBesar
//
// Indent guides: a thin vertical line at every level of indentation of nested lists and indented code, so the shape of
// an outline can be followed down the page. The positions are measured from the real text (the font is not
// monospaced), then painted as backgrounds of the lines themselves. Whether they show is the page's
// data-indent-guides setting, in CSS.

import { indentUnit } from '@codemirror/language';
import { EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view';

const LINE = 'linear-gradient(var(--guide, rgb(127 127 127 / .28)), var(--guide, rgb(127 127 127 / .28)))';

export const indentGuides = ViewPlugin.fromClass(
  class {
    painted = new Set<HTMLElement>();
    constructor(readonly view: EditorView) {
      this.schedule();
    }
    update(u: ViewUpdate) {
      if (u.docChanged || u.viewportChanged || u.geometryChanged || u.focusChanged) this.schedule();
    }
    schedule() {
      this.view.requestMeasure({
        key: this,
        read: (view) => {
          const unit = Math.max(1, view.state.facet(indentUnit).length);
          const jobs: Array<{ el: HTMLElement; xs: number[] }> = [];
          for (const { from, to } of view.visibleRanges) {
            for (let pos = from; pos <= to; ) {
              const line = view.state.doc.lineAt(pos);
              pos = line.to + 1;
              const m = /^[ \t]+/.exec(line.text);
              if (!m) continue;
              if (line.text.trim() === '') continue;
              // columns of indentation: a tab is one level, spaces count by the indent unit
              const ws = m[0];
              const levels: number[] = [];
              let col = 0;
              for (let i = 0; i < ws.length; i++) {
                if (ws[i] === '\t') { levels.push(i); col = 0; }
                else if (++col === unit) { levels.push(i); col = 0; }
              }
              if (!levels.length) continue;
              const dom = view.domAtPos(line.from).node;
              const el = (dom.nodeType === 1 ? (dom as Element) : dom.parentElement)?.closest('.cm-line') as HTMLElement | null;
              if (!el) continue;
              const base = el.getBoundingClientRect().left;
              const xs: number[] = [];
              for (const i of levels) {
                const c = view.coordsAtPos(line.from + i, -1);
                if (c) xs.push(Math.round(c.left - base));
              }
              if (xs.length) jobs.push({ el, xs });
            }
          }
          return jobs;
        },
        write: (jobs) => {
          const now = new Set<HTMLElement>();
          for (const { el, xs } of jobs) {
            el.style.backgroundImage = xs.map(() => LINE).join(',');
            el.style.backgroundSize = xs.map(() => '1px 100%').join(',');
            el.style.backgroundRepeat = 'no-repeat';
            el.style.backgroundPosition = xs.map((x) => `${x}px 0`).join(',');
            now.add(el);
          }
          for (const el of this.painted) if (!now.has(el) && el.isConnected) el.style.backgroundImage = el.style.backgroundSize = el.style.backgroundPosition = '';
          this.painted = now;
        },
      });
    }
    destroy() {
      for (const el of this.painted) el.style.backgroundImage = '';
    }
  },
);
