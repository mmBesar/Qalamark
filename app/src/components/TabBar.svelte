<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<!-- Copyright (C) 2026 mmBesar -->
<script lang="ts">
  // Several notes open at once, like the tabs of a browser.
  import Icon from './Icon.svelte';
  import { ctxmenu } from '../lib/ctxmenu.svelte.ts';
  import { store } from '../lib/store.svelte.ts';
  import { tabMenu } from '../lib/tabmenu.ts';

  let { side = false }: { side?: boolean } = $props();
  const t = store.t;
  const ids = $derived(side ? store.split.tabs : store.tabs);
  const active = $derived(side ? store.split.id : store.currentId);
  const choose = (id: string) => { if (side) { store.split.id = id; store.focusSide = 'side'; } else { store.currentId = id; store.focusSide = 'main'; } };
  const closeIt = (id: string) => (side ? store.closeSideTab(id) : store.closeTabs([id]));
  // a tab can be dragged onto the other page's strip: it moves over
  const take = (e: DragEvent) => {
    e.preventDefault();
    const id = e.dataTransfer?.getData('text/plain');
    dragging = over = null;
    if (!id) return;
    if (side && store.tabs.includes(id)) store.openInSide(id);
    else if (!side && store.split.tabs.includes(id)) store.sideToMain(id);
  };
  const title = (id: string) => store.notes.find((n) => n.id === id)?.title ?? '…';
  let dragging = $state<string | null>(null);
  let over = $state<string | null>(null);
  let strip = $state<HTMLElement>();

  $effect(() => {
    void active;
    // keep the active tab in view
    queueMicrotask(() => strip?.querySelector('.tab.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
  });

  function menu(e: MouseEvent, id: string) {
    e.preventDefault();
    ctxmenu.show(e.clientX, e.clientY, tabMenu(id, side));
  }
</script>

{#if ids.length}
  <div class="tabbar" class:sidebar-strip={side} role="tablist" tabindex="-1" bind:this={strip} ondragover={(e) => e.preventDefault()} ondrop={take}>
    {#each ids as id (id)}
      <div
        class="tab"
        class:on={id === active}
        class:over={over === id && dragging !== id}
        class:pinned={!side && store.isPinned(id)}
        role="tab"
        tabindex="0"
        aria-selected={id === active}
        draggable="true"
        ondragstart={(e) => { dragging = id; e.dataTransfer?.setData('text/plain', id); }}
        ondragover={(e) => { e.preventDefault(); over = id; }}
        ondragleave={() => (over = null)}
        ondrop={(e) => { e.preventDefault(); e.stopPropagation(); if (dragging && dragging !== id && ids.includes(dragging)) { if (side) store.moveSideTab(dragging, id); else store.moveTab(dragging, id); dragging = over = null; } else take(e); }}
        ondragend={() => (dragging = over = null)}
        onclick={() => choose(id)}
        onauxclick={(e) => { if (e.button === 1) { e.preventDefault(); if (side || !store.isPinned(id)) closeIt(id); } }}
        onkeydown={(e) => { if (e.key === 'Enter') choose(id); }}
        oncontextmenu={(e) => menu(e, id)}
        title={title(id)}
      >
        {#if !side && store.isPinned(id)}<Icon name="pin" size={12} />{/if}
        <span class="name">{title(id)}</span>
        {#if side || !store.isPinned(id)}<button class="x" aria-label={t('tabClose')} onclick={(e) => { e.stopPropagation(); closeIt(id); }}><Icon name="close" size={13} /></button>{/if}
      </div>
    {/each}
  </div>
{/if}

<style>
  .tabbar { display: flex; gap: 2px; padding: 0.35rem 0.6rem 0; overflow-x: auto; scrollbar-width: none; background: color-mix(in srgb, var(--ink) 4%, var(--bg)); border-bottom: 1px solid var(--line); flex: none; }
  .tabbar::-webkit-scrollbar { display: none; }
  .tab { display: flex; align-items: center; gap: 0.3rem; min-width: 7rem; max-width: 14rem; padding: 0.35rem 0.3rem 0.35rem 0.8rem; border-radius: 9px 9px 0 0; color: var(--muted); cursor: pointer; user-select: none; position: relative; border: 1px solid transparent; border-bottom: 0; margin-bottom: -1px; flex: none; }
  .tab:hover { background: color-mix(in srgb, var(--ink) 6%, transparent); color: var(--ink); }
  .tab.on { background: var(--bg); color: var(--ink); border-color: var(--line); }
  .tab.on::before { content: ''; position: absolute; inset-inline: 8px; top: 0; height: 2px; border-radius: 2px; background: var(--accent); }
  .tab.over { box-shadow: inset 2px 0 0 var(--accent); }
  .tab.pinned { min-width: 0; max-width: 8rem; padding-inline: 0.7rem; }
  .tab.pinned .name { font-size: 0.82rem; }
  .name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.88rem; }
  .x { width: 1.5rem; height: 1.5rem; border: 0; border-radius: 6px; background: none; color: inherit; display: grid; place-items: center; padding: 0; opacity: 0; }
  .tab:hover .x, .tab.on .x, .tab:focus-within .x { opacity: 0.7; }
  .x:hover { opacity: 1 !important; background: color-mix(in srgb, var(--ink) 12%, transparent); }
  @media (pointer: coarse) { .x { opacity: 0.7; width: 2rem; height: 2rem; } .tab { padding-block: 0.5rem; } }
  @media (max-width: 760px) { .tab { min-width: 6rem; max-width: 10rem; } }
</style>
