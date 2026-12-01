// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 mmBesar
//
// The right-click menu of an open note, the same wherever the open notes are listed (the bar, the side list).
import type { MenuItem } from './ctxmenu.svelte.ts';
import { store } from './store.svelte.ts';

export function tabMenu(id: string, side = false): MenuItem[] {
  const t = store.t;
  if (side) {
    const others = store.split.tabs.filter((x) => x !== id);
    return [
      { label: t('splitMoveBack'), icon: 'split', run: () => store.sideToMain(id) },
      { sep: true },
      { label: t('tabClose'), icon: 'close', run: () => store.closeSideTab(id) },
      { label: t('tabCloseOthers'), icon: 'close', disabled: others.length === 0, run: () => others.forEach((x) => store.closeSideTab(x)) },
      { label: t('splitFlip'), icon: 'split', run: () => store.setLayout({ splitAxis: store.s.splitAxis === 'rows' ? 'cols' : 'rows' }) },
      { label: t('splitClose'), icon: 'close', run: () => store.closeSplit() },
    ];
  }
  const i = store.tabs.indexOf(id);
  const loose = (ids: string[]) => ids.filter((x) => !store.isPinned(x));
  return [
    { label: store.isPinned(id) ? t('tabUnpin') : t('tabPin'), icon: 'pin', run: () => store.pinTab(id, !store.isPinned(id)) },
    { label: t('splitOpenSide'), icon: 'split', disabled: !store.desk || (store.tabs.length < 2 && id === store.currentId), run: () => store.openInSide(id) },
    { sep: true },
    { label: t('tabClose'), icon: 'close', disabled: store.isPinned(id), run: () => store.closeTabs([id]) },
    { label: t('tabCloseOthers'), icon: 'close', disabled: loose(store.tabs.filter((x) => x !== id)).length === 0, run: () => { store.currentId = id; store.closeTabs(loose(store.tabs.filter((x) => x !== id))); } },
    { label: t('tabCloseRight'), icon: 'close', disabled: loose(store.tabs.slice(i + 1)).length === 0, run: () => store.closeTabs(loose(store.tabs.slice(i + 1))) },
    { sep: true },
    { label: t('tabCloseAll'), icon: 'close', disabled: loose(store.tabs).length === 0, run: () => store.closeTabs(loose([...store.tabs])) },
  ];
}
