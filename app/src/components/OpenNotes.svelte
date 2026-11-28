<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<!-- Copyright (C) 2026 mmBesar -->
<script lang="ts">
  // The notes you have open, as a vertical list: pinned ones first, drag to reorder, close with the cross, right-click for more.
  // It sits above the files (or in a panel of its own); the bar over the page is the other way to show the same thing.
  import Icon from './Icon.svelte';
  import { ctxmenu } from '../lib/ctxmenu.svelte.ts';
  import { store } from '../lib/store.svelte.ts';
  import { tabMenu } from '../lib/tabmenu.ts';
  import { slide } from 'svelte/transition';

  let { section = false }: { section?: boolean } = $props();
  const t = store.t;
  const title = (id: string) => store.notes.find((n) => n.id === id)?.title ?? '…';
  let dragging = $state<string | null>(null);
  let over = $state<string | null>(null);
  let shut = $state((() => { try { return localStorage.getItem('qm.openShut') === '1'; } catch { return false; } })());
  const fold = () => {
    shut = !shut;
    try { localStorage.setItem('qm.openShut', shut ? '1' : '0'); } catch { /* fine */ }
  };
</script>

<div class="open-notes" class:section>
  {#if section}
    <button class="head" aria-expanded={!shut} onclick={fold}>
      <span class="caret" class:open={!shut}><Icon name="chevron-right" size={14} /></span>
      <span class="grow">{t('openNotes')}</span>
      <span class="count">{store.tabs.length}</span>
    </button>
  {/if}
  {#if !section || !shut}
    <ul role="tablist" aria-label={t('openNotes')} transition:slide|global={{ duration: 160 }}>
      {#each store.tabs as id (id)}
        <li
          class="otab"
          class:on={id === store.currentId}
          class:over={over === id && dragging !== id}
          class:pinned={store.isPinned(id)}
          role="tab"
          tabindex="0"
          aria-selected={id === store.currentId}
          draggable="true"
          dir="auto"
          title={title(id)}
          ondragstart={(e) => { dragging = id; e.dataTransfer?.setData('text/plain', id); }}
          ondragover={(e) => { e.preventDefault(); over = id; }}
          ondragleave={() => (over = null)}
          ondrop={(e) => { e.preventDefault(); if (dragging && dragging !== id) store.moveTab(dragging, id); dragging = over = null; }}
          ondragend={() => (dragging = over = null)}
          onclick={() => { store.currentId = id; if (store.small) store.closeSmallPanel(); }}
          onauxclick={(e) => { if (e.button === 1) { e.preventDefault(); if (!store.isPinned(id)) store.closeTabs([id]); } }}
          onkeydown={(e) => { if (e.key === 'Enter') store.currentId = id; }}
          oncontextmenu={(e) => { e.preventDefault(); ctxmenu.show(e.clientX, e.clientY, tabMenu(id)); }}
        >
          <span class="ico"><Icon name={store.isPinned(id) ? 'pin' : 'note'} size={14} /></span>
          <span class="name">{title(id)}</span>
          {#if !store.isPinned(id)}<button class="x" aria-label={t('tabClose')} onclick={(e) => { e.stopPropagation(); store.closeTabs([id]); }}><Icon name="close" size={13} /></button>{/if}
        </li>
      {:else}
        <li class="none muted">{t('openNone')}</li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .open-notes { display: flex; flex-direction: column; min-height: 0; }
  .open-notes.section { border-bottom: 1px solid var(--line); padding-bottom: 0.45rem; margin-bottom: 0.2rem; max-height: 42%; }
  .head { display: flex; align-items: center; gap: 0.3rem; width: 100%; border: 0; background: none; padding: 0.3rem 0.4rem; color: var(--muted); font-size: 0.74rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; text-align: start; }
  .head:hover { color: var(--ink); background: none; }
  .grow { flex: 1; }
  .count { font-weight: 500; opacity: 0.8; }
  .caret { display: inline-flex; transition: transform 0.16s; }
  .caret.open { transform: rotate(90deg); }
  :global([dir='rtl']) .caret.open { transform: rotate(90deg); }
  ul { list-style: none; margin: 0; padding: 0; overflow: auto; min-height: 0; }
  .otab { display: flex; align-items: center; gap: 0.45rem; padding: 0.38rem 0.5rem; border-radius: 8px; color: var(--muted); cursor: pointer; user-select: none; position: relative; }
  .otab:hover { background: color-mix(in srgb, var(--ink) 6%, transparent); color: var(--ink); }
  .otab.on { background: var(--accent-soft); color: var(--ink); font-weight: 600; }
  .otab.on::before { content: ''; position: absolute; inset-block: 6px; inset-inline-start: 0; width: 3px; border-radius: 3px; background: var(--accent); }
  .otab.over { box-shadow: inset 0 2px 0 var(--accent); }
  .ico { display: inline-flex; flex: none; opacity: 0.8; }
  .otab.pinned .ico { color: var(--accent); opacity: 1; }
  .name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.9rem; }
  .x { width: 1.5rem; height: 1.5rem; border: 0; border-radius: 6px; background: none; color: inherit; display: grid; place-items: center; padding: 0; opacity: 0; flex: none; }
  .otab:hover .x, .otab.on .x, .otab:focus-within .x { opacity: 0.7; }
  .x:hover { opacity: 1 !important; background: color-mix(in srgb, var(--ink) 12%, transparent); }
  .none { padding: 0.5rem; font-size: 0.85rem; }
</style>
