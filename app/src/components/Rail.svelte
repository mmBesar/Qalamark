<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<!-- Copyright (C) 2026 mmBesar -->
<script lang="ts">
  // A slim column of icons at one edge of the window: the logo, the panels that live on this side, and (on the start side) settings.
  // A click opens the panel on that module, or folds it when it is already showing; drag an icon to rearrange; right-click for more.
  import Icon from './Icon.svelte';
  import { ctxmenu } from '../lib/ctxmenu.svelte.ts';
  import { MODULES, type ModuleId, type Side } from '../lib/layout.ts';
  import { store } from '../lib/store.svelte.ts';

  let { side, onSettings }: { side: Side; onSettings: () => void } = $props();
  const t = store.t;
  // the contents panel opens from the button at the top right of the page, not from a rail
  const mods = $derived(store.railOf(side).filter((m) => m !== 'outline'));
  const rtl = () => document.documentElement.dir === 'rtl';
  /** "start" is the right edge in Arabic */
  const physical = (s: Side) => ((s === 'start') !== rtl() ? 'left' : 'right');
  let drag = $state<ModuleId | null>(null);
  let over = $state<{ id: ModuleId | null } | null>(null);

  function menu(e: MouseEvent, id: ModuleId) {
    e.preventDefault();
    const other: Side = side === 'start' ? 'end' : 'start';
    ctxmenu.show(e.clientX, e.clientY, [
      { label: physical(other) === 'left' ? t('railToLeft') : t('railToRight'), icon: physical(other) === 'left' ? 'chevron-left' : 'chevron-right', run: () => store.moveModule(id, other) },
      { label: t('railHide'), icon: 'close', run: () => store.moveModule(id, 'hidden') },
      { sep: true },
      { label: t('railLayout'), icon: 'sliders', run: () => { store.settingsGo = 'layout'; store.settingsOpen = true; } },
    ]);
  }
  function drop(e: DragEvent, before: ModuleId | null) {
    e.preventDefault();
    e.stopPropagation();
    const id = drag;
    drag = over = null;
    if (!id) return;
    const list = store.layout[side].filter((x) => x !== id);
    const at = before ? list.indexOf(before) : list.length;
    store.moveModule(id, side, at < 0 ? list.length : at);
  }
</script>

{#if side === 'end' ? mods.length > 0 || drag : true}
  <nav class="rail rail-{side}" class:dropping={!!drag} aria-label={t('sidebar')} ondragover={(e) => { if (drag) { e.preventDefault(); over = { id: null }; } }} ondrop={(e) => drop(e, null)} role="toolbar" tabindex="-1">
    {#if side === 'start'}<img class="logo" src="./icon.svg" alt="" width="26" height="26" draggable="false" />{/if}
    {#each mods as id (id)}
      {@const open = store.panelOpen(side) && store.panelModule(side) === id}
      <button
        class="icon"
        class:on={open}
        class:over={over?.id === id && drag !== id}
        data-module={id}
        title={t(MODULES[id].label as never)}
        aria-label={t(MODULES[id].label as never)}
        aria-pressed={open}
        draggable="true"
        ondragstart={(e) => { drag = id; e.dataTransfer?.setData('application/x-qm-module', id); }}
        ondragover={(e) => { if (drag) { e.preventDefault(); e.stopPropagation(); over = { id }; } }}
        ondrop={(e) => drop(e, id)}
        ondragend={() => (drag = over = null)}
        oncontextmenu={(e) => menu(e, id)}
        onclick={() => store.clickModule(id)}
      ><Icon name={MODULES[id].icon} size={20} /></button>
    {/each}
    <span class="grow"></span>
    {#if side === 'start'}
      <button class="icon" data-act="settings" title={t('settings')} aria-label={t('settings')} onclick={onSettings}><Icon name="settings" size={20} /></button>
    {/if}
  </nav>
{/if}
