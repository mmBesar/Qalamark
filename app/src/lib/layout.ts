// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 mmBesar
//
// The desktop layout: a rail on each side of the note, each rail holding modules (Files, Search, ...), and a panel that
// shows one module of its side. Where each module lives is the user's choice; this file is only the rules.
// Sides are "start" and "end" (so Arabic mirrors them: start is on the right there).

export type ModuleId = 'files' | 'open' | 'search' | 'recent' | 'outline';
export type Side = 'start' | 'end';
export type TabsAt = 'side' | 'top' | 'panel';
export type StatusAt = 'top' | 'bottom' | 'hidden';

export interface ModuleInfo {
  icon: string;
  /** i18n key of its name */
  label: string;
  home: Side;
}

export const MODULES: Record<ModuleId, ModuleInfo> = {
  files: { icon: 'files', label: 'viewFiles', home: 'start' },
  open: { icon: 'tabs', label: 'openNotes', home: 'start' },
  search: { icon: 'search', label: 'viewSearch', home: 'start' },
  recent: { icon: 'clock', label: 'viewRecent', home: 'start' },
  outline: { icon: 'toc', label: 'toc', home: 'end' },
};
export const MODULE_IDS = Object.keys(MODULES) as ModuleId[];

export interface Layout {
  start: ModuleId[];
  end: ModuleId[];
  hidden: ModuleId[];
  /** the module each side's panel shows (kept while the panel is collapsed) */
  startModule: ModuleId;
  endModule: ModuleId;
  startOpen: boolean;
  endOpen: boolean;
  /** panel widths, px (the start one is the old sidebar width setting) */
  startWidth: number;
  endWidth: number;
}

export function defaultLayout(): Layout {
  return {
    start: ['files', 'search', 'recent'],
    end: ['outline'],
    hidden: ['open'],
    startModule: 'files',
    endModule: 'outline',
    startOpen: true,
    endOpen: false,
    startWidth: 304,
    endWidth: 300,
  };
}

const isId = (x: unknown): x is ModuleId => typeof x === 'string' && x in MODULES;
const num = (x: unknown, d: number, lo: number, hi: number) => (typeof x === 'number' && isFinite(x) ? Math.min(hi, Math.max(lo, Math.round(x))) : d);

/** Whatever was saved, made safe: unknown modules dropped, each one in exactly one place, new ones at home. */
export function cleanLayout(raw: unknown): Layout {
  const d = defaultLayout();
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const seen = new Set<ModuleId>();
  const list = (x: unknown): ModuleId[] => {
    const out: ModuleId[] = [];
    if (Array.isArray(x)) for (const id of x) if (isId(id) && !seen.has(id)) { seen.add(id); out.push(id); }
    return out;
  };
  const start = list(r.start);
  const end = list(r.end);
  const hidden = list(r.hidden);
  const fresh = !('start' in r) && !('end' in r);
  for (const id of MODULE_IDS) {
    if (seen.has(id)) continue;
    if (fresh && d.hidden.includes(id)) hidden.push(id);
    else (MODULES[id].home === 'start' ? start : end).push(id);
  }
  const pick = (m: unknown, side: ModuleId[], fallback: ModuleId): ModuleId => (isId(m) && side.includes(m) ? m : side[0] ?? fallback);
  return {
    start,
    end,
    hidden,
    startModule: pick(r.startModule, start, d.startModule),
    endModule: pick(r.endModule, end, d.endModule),
    startOpen: typeof r.startOpen === 'boolean' ? r.startOpen : d.startOpen,
    endOpen: typeof r.endOpen === 'boolean' ? r.endOpen : d.endOpen,
    startWidth: num(r.startWidth, d.startWidth, 200, 560),
    endWidth: num(r.endWidth, d.endWidth, 220, 560),
  };
}

/** The modules a rail shows: the "open notes" one only where tabs are their own panel. */
export function railModules(l: Layout, side: Side, tabsAt: TabsAt): ModuleId[] {
  return l[side].filter((id) => id !== 'open' || tabsAt === 'panel');
}

export function sideOf(l: Layout, id: ModuleId): Side | 'hidden' {
  return l.start.includes(id) ? 'start' : l.end.includes(id) ? 'end' : 'hidden';
}

/** Put a module on a side (at `index`, or last), or hide it; returns a new layout. */
export function placeModule(l: Layout, id: ModuleId, to: Side | 'hidden', index?: number): Layout {
  const next: Layout = { ...l, start: l.start.filter((x) => x !== id), end: l.end.filter((x) => x !== id), hidden: l.hidden.filter((x) => x !== id) };
  const target = next[to];
  const at = index === undefined ? target.length : Math.min(Math.max(index, 0), target.length);
  target.splice(at, 0, id);
  // a panel that showed it moves on to another module of its side (or collapses when none is left)
  if (next.startModule === id && to !== 'start') {
    next.startModule = next.start[0] ?? next.startModule;
    if (!next.start.length) next.startOpen = false;
  }
  if (next.endModule === id && to !== 'end') {
    next.endModule = next.end[0] ?? next.endModule;
    if (!next.end.length) next.endOpen = false;
  }
  if (to === 'start' && !next.start.includes(next.startModule)) next.startModule = id;
  if (to === 'end' && !next.end.includes(next.endModule)) next.endModule = id;
  return next;
}

/** Move a module one place up or down inside its side. */
export function nudgeModule(l: Layout, id: ModuleId, by: -1 | 1): Layout {
  const side = sideOf(l, id);
  if (side === 'hidden') return l;
  const list = [...l[side]];
  const i = list.indexOf(id);
  const j = i + by;
  if (j < 0 || j >= list.length) return l;
  [list[i], list[j]] = [list[j]!, list[i]!];
  return { ...l, [side]: list };
}
