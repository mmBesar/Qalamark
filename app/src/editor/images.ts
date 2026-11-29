// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 mmBesar
//
// Pictures: ![alt](url) shows the picture (the raw text comes back when the cursor
// is on it), and pasting or dropping a picture uploads it and writes the link.

import { syntaxTree } from '@codemirror/language';
import type { SyntaxNode } from '@lezer/common';
import { type Extension, Prec, type Range } from '@codemirror/state';
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate, WidgetType } from '@codemirror/view';
import { readingMode } from './livepreview.ts';

export interface ImageHooks {
  /** Turn a link in the note into something an <img> can show (null = cannot). */
  resolve: (url: string) => Promise<string | null>;
  /** Save a pasted or dropped picture; returns the markdown to insert (null = refused). */
  upload?: (blob: Blob) => Promise<string | null>;
}

/** `![a cat|300](url)` is a picture 300 px wide (the Obsidian way, so notes stay portable); the part after the bar is not text. */
export function splitSize(alt: string): { alt: string; width: number | null } {
  const m = /^(.*?)\s*\|\s*(\d{2,4})(?:x\d{2,4})?$/.exec(alt);
  return m ? { alt: m[1]!, width: Number(m[2]) } : { alt, width: null };
}

class PictureWidget extends WidgetType {
  constructor(
    readonly url: string,
    readonly alt: string,
    readonly hooks: ImageHooks,
    readonly editable = false,
  ) {
    super();
  }
  eq(o: PictureWidget) {
    return o.url === this.url && o.alt === this.alt && o.editable === this.editable;
  }
  toDOM(view: EditorView) {
    const wrap = document.createElement('span');
    wrap.className = 'cm-picture';
    const { alt, width } = splitSize(this.alt);
    const img = document.createElement('img');
    img.alt = alt;
    if (width) img.style.width = width + 'px';
    img.loading = 'lazy';
    img.addEventListener('error', () => {
      wrap.classList.add('cm-picture-broken');
      wrap.textContent = `🖼 ${alt || this.url}`;
    });
    wrap.append(img);
    if (this.editable) wrap.append(grip(view, wrap, img));
    void this.hooks.resolve(this.url).then((src) => {
      if (src) img.src = src;
      else {
        wrap.classList.add('cm-picture-broken');
        wrap.textContent = `🖼 ${alt || this.url}`;
      }
    });
    return wrap;
  }
  ignoreEvent() {
    return false;
  }
}

/** Drag the corner to size a picture; the width is written into the picture's text (`|300`) when you let go. */
function grip(view: EditorView, wrap: HTMLElement, img: HTMLImageElement): HTMLElement {
  const g = document.createElement('span');
  g.className = 'cm-picture-grip';
  g.title = '↔';
  g.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    g.setPointerCapture(e.pointerId);
    const startX = e.clientX;
    const startW = img.getBoundingClientRect().width;
    const rtl = getComputedStyle(wrap).direction === 'rtl';
    const max = Math.max(60, view.contentDOM.clientWidth - 8);
    const widthAt = (x: number) => Math.round(Math.min(max, Math.max(40, startW + (rtl ? startX - x : x - startX))));
    const move = (ev: PointerEvent) => { img.style.width = widthAt(ev.clientX) + 'px'; wrap.classList.add('sizing'); };
    const up = (ev: PointerEvent) => {
      g.removeEventListener('pointermove', move);
      g.removeEventListener('pointerup', up);
      g.removeEventListener('pointercancel', up);
      wrap.classList.remove('sizing');
      const w = widthAt(ev.clientX);
      const pos = view.posAtDOM(wrap);
      let node: SyntaxNode | null = syntaxTree(view.state).resolveInner(pos, 1);
      while (node && node.name !== 'Image') node = node.parent;
      if (!node) return;
      const { from, to } = node;
      const text = view.state.doc.sliceString(from, to);
      const m = /^!\[([^\]]*)\](.*)$/s.exec(text);
      if (!m) return;
      const alt = splitSize(m[1]!).alt;
      view.dispatch({ changes: { from, to, insert: `![${alt}|${w}]${m[2]}` }, userEvent: 'input.resize' });
    };
    g.addEventListener('pointermove', move);
    g.addEventListener('pointerup', up);
    g.addEventListener('pointercancel', up);
  });
  return g;
}

function build(view: EditorView, hooks: ImageHooks): DecorationSet {
  const out: Range<Decoration>[] = [];
  const reading = view.state.facet(readingMode);
  const sel = view.state.selection.ranges;
  for (const { from, to } of view.visibleRanges) {
    syntaxTree(view.state).iterate({
      from,
      to,
      enter: (n) => {
        if (n.name !== 'Image') return;
        const text = view.state.doc.sliceString(n.from, n.to);
        const m = /^!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)$/.exec(text);
        if (!m) return;
        const editing = !reading && sel.some((r) => r.from <= n.to && r.to >= n.from);
        if (editing) return;
        out.push(Decoration.replace({ widget: new PictureWidget(m[2]!, m[1]!, hooks, !reading && view.state.facet(EditorView.editable)) }).range(n.from, n.to));
      },
    });
  }
  return Decoration.set(out, true);
}

export function pictures(hooks: ImageHooks): Extension {
  const plugin = ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = build(view, hooks);
      }
      update(u: ViewUpdate) {
        if (u.docChanged || u.viewportChanged || u.selectionSet || u.transactions.length) this.decorations = build(u.view, hooks);
      }
    },
    { decorations: (v) => v.decorations },
  );

  const insert = async (view: EditorView, files: File[], at: number) => {
    let pos = at;
    for (const f of files) {
      const md = await hooks.upload!(f);
      if (!md) continue;
      const text = md + '\n';
      view.dispatch({ changes: { from: pos, insert: text }, selection: { anchor: pos + text.length } });
      pos += text.length;
    }
  };
  const pictureFiles = (list: DataTransfer | null) => Array.from(list?.files ?? []).filter((f) => f.type.startsWith('image/'));

  return [
    Prec.high(plugin),
    EditorView.domEventHandlers({
      paste(e, view) {
        const files = pictureFiles(e.clipboardData);
        if (!hooks.upload || files.length === 0) return false;
        e.preventDefault();
        void insert(view, files, view.state.selection.main.head);
        return true;
      },
      drop(e, view) {
        const files = pictureFiles(e.dataTransfer);
        if (!hooks.upload || files.length === 0) return false;
        e.preventDefault();
        const at = view.posAtCoords({ x: e.clientX, y: e.clientY }) ?? view.state.selection.main.head;
        void insert(view, files, at);
        return true;
      },
    }),
  ];
}
