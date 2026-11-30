<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<!-- Copyright (C) 2026 mmBesar -->
<script lang="ts">
  // A date and time box with a calendar that opens beside it. You can still type the value by hand (2026-12-01, 2026-12-01 09:30,
  // 09:30): the calendar only fills the same text in, so nothing here is a hidden format.
  import { tick } from 'svelte';
  import Icon from './Icon.svelte';
  import { store } from '../lib/store.svelte.ts';
  import { pop } from '../lib/motion.ts';

  type Mode = 'date' | 'datetime' | 'time';
  let { value, mode = 'date', readOnly = false, id, onchange }: { value: string; mode?: Mode; readOnly?: boolean; id?: string; onchange: (v: string) => void } = $props();
  const t = store.t;
  const pad = (n: number) => String(n).padStart(2, '0');
  const lang = $derived(store.lang === 'ar' ? 'ar' : 'en');

  /** What the text says: year, month (0-based), day, hour, minute — missing parts are null. */
  function parse(v: string) {
    const m = /^\s*(?:(\d{4})-(\d{1,2})-(\d{1,2}))?[T\s]*(?:(\d{1,2}):(\d{2}))?\s*$/.exec(v);
    if (!m) return null;
    return { y: m[1] ? +m[1] : null, mo: m[2] ? +m[2] - 1 : null, d: m[3] ? +m[3] : null, h: m[4] ? +m[4] : null, mi: m[5] ? +m[5] : null };
  }
  const cur = $derived(parse(value));

  let open = $state(false);
  let box = $state<HTMLElement | null>(null);
  let pos = $state({ x: 0, y: 0 });
  let viewY = $state(new Date().getFullYear());
  let viewM = $state(new Date().getMonth());
  let h = $state(9);
  let mi = $state(0);

  const today = () => { const n = new Date(); return { y: n.getFullYear(), mo: n.getMonth(), d: n.getDate() }; };
  const weekStart = $derived.by(() => {
    try {
      const w = (new Intl.Locale(lang) as unknown as { weekInfo?: { firstDay: number }; getWeekInfo?: () => { firstDay: number } });
      const fd = w.getWeekInfo?.().firstDay ?? w.weekInfo?.firstDay;
      if (fd) return fd % 7; // 1 = Monday … 7 = Sunday → 0 = Sunday
    } catch { /* use the default */ }
    return lang === 'ar' ? 6 : 1;
  });
  const dayNames = $derived(Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(lang, { weekday: 'short' }).format(new Date(2024, 0, 7 + ((i + weekStart) % 7)))));
  const monthName = $derived(new Intl.DateTimeFormat(lang, { month: 'long' }).format(new Date(viewY, viewM, 1)));
  const cells = $derived.by(() => {
    const first = new Date(viewY, viewM, 1);
    const lead = (first.getDay() - weekStart + 7) % 7;
    return Array.from({ length: 42 }, (_, i) => new Date(viewY, viewM, 1 - lead + i));
  });

  const text = (y: number, mo: number, d: number, hh: number | null, mm: number | null) => {
    const date = `${y}-${pad(mo + 1)}-${pad(d)}`;
    return mode === 'datetime' ? `${date} ${pad(hh ?? 9)}:${pad(mm ?? 0)}` : date;
  };

  async function show() {
    if (readOnly || open) return;
    const n = today();
    viewY = cur?.y ?? n.y;
    viewM = cur?.mo ?? n.mo;
    h = cur?.h ?? 9;
    mi = cur?.mi ?? 0;
    const r = box!.getBoundingClientRect();
    pos = { x: r.left, y: r.bottom + 6 };
    open = true;
    await tick();
    const pop_ = document.querySelector('.dp-pop') as HTMLElement | null;
    if (pop_) {
      const b = pop_.getBoundingClientRect();
      const rtl = document.documentElement.dir === 'rtl';
      let x = rtl ? r.right - b.width : r.left;
      x = Math.max(8, Math.min(x, innerWidth - b.width - 8));
      let y = r.bottom + 6;
      if (y + b.height > innerHeight - 8) y = Math.max(8, r.top - b.height - 6);
      pos = { x, y };
    }
  }
  const close = () => (open = false);
  const stepMonth = (d: number) => { const n = new Date(viewY, viewM + d, 1); viewY = n.getFullYear(); viewM = n.getMonth(); };
  const pick = (d: Date) => {
    onchange(text(d.getFullYear(), d.getMonth(), d.getDate(), h, mi));
    if (mode === 'date') close();
  };
  const setTimePart = () => {
    const c = cur;
    if (mode === 'time') onchange(`${pad(h)}:${pad(mi)}`);
    else if (c?.y != null) onchange(text(c.y, c.mo!, c.d!, h, mi));
  };
  const isSel = (d: Date) => !!cur && cur.y === d.getFullYear() && cur.mo === d.getMonth() && cur.d === d.getDate();
  const isToday = (d: Date) => { const n = today(); return d.getFullYear() === n.y && d.getMonth() === n.mo && d.getDate() === n.d; };
  const now = () => { const n = new Date(); h = n.getHours(); mi = n.getMinutes(); if (mode === 'time') onchange(`${pad(h)}:${pad(mi)}`); else { onchange(text(n.getFullYear(), n.getMonth(), n.getDate(), h, mi)); viewY = n.getFullYear(); viewM = n.getMonth(); } };
  const clear = () => { onchange(''); close(); };
  const bump = (what: 'h' | 'mi', d: number) => { if (what === 'h') h = (h + d + 24) % 24; else mi = (mi + d + 60) % 60; setTimePart(); };
</script>

<svelte:window onkeydown={(e) => { if (open && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } }} />

<span class="dp" bind:this={box}>
  <input {id} value={value} disabled={readOnly} placeholder={mode === 'time' ? '09:30' : mode === 'datetime' ? '2026-12-01 09:30' : '2026-12-01'} onchange={(e) => onchange(e.currentTarget.value)} />
  {#if !readOnly}<button type="button" class="dp-btn" aria-label={t('pickDate')} title={t('pickDate')} onclick={show}><Icon name={mode === 'time' ? 'clock' : 'calendar'} size={16} /></button>{/if}
</span>

{#if open}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="dp-scrim" onpointerdown={close}></div>
  <div class="dp-pop" role="dialog" aria-label={t('pickDate')} transition:pop|global style:left="{pos.x}px" style:top="{pos.y}px">
    {#if mode !== 'time'}
      <div class="dp-head">
        <button type="button" class="icon sm" aria-label="‹" onclick={() => stepMonth(-1)}><Icon name={document.documentElement.dir === 'rtl' ? 'chevron-right' : 'chevron-left'} size={16} /></button>
        <span class="dp-title">{monthName} <button type="button" class="dp-year" onclick={() => (viewY -= 1)} aria-label="−">‹</button><b>{viewY}</b><button type="button" class="dp-year" onclick={() => (viewY += 1)} aria-label="+">›</button></span>
        <button type="button" class="icon sm" aria-label="›" onclick={() => stepMonth(1)}><Icon name={document.documentElement.dir === 'rtl' ? 'chevron-left' : 'chevron-right'} size={16} /></button>
      </div>
      <div class="dp-grid">
        {#each dayNames as n}<span class="dp-dow">{n}</span>{/each}
        {#each cells as d (d.getTime())}
          <button type="button" class="dp-day" class:out={d.getMonth() !== viewM} class:sel={isSel(d)} class:today={isToday(d)} onclick={() => pick(d)}>{d.getDate()}</button>
        {/each}
      </div>
    {/if}
    {#if mode !== 'date'}
      <div class="dp-time">
        <span class="dp-spin"><button type="button" onclick={() => bump('h', 1)} aria-label="+">▴</button><input inputmode="numeric" value={pad(h)} onchange={(e) => { h = Math.min(23, Math.max(0, +e.currentTarget.value || 0)); setTimePart(); }} /><button type="button" onclick={() => bump('h', -1)} aria-label="−">▾</button></span>
        <b>:</b>
        <span class="dp-spin"><button type="button" onclick={() => bump('mi', 5)} aria-label="+">▴</button><input inputmode="numeric" value={pad(mi)} onchange={(e) => { mi = Math.min(59, Math.max(0, +e.currentTarget.value || 0)); setTimePart(); }} /><button type="button" onclick={() => bump('mi', -5)} aria-label="−">▾</button></span>
      </div>
    {/if}
    <div class="dp-foot">
      <button type="button" class="ghost small" onclick={() => { const n = new Date(); if (mode === 'time') now(); else { pick(n); viewY = n.getFullYear(); viewM = n.getMonth(); } }}>{mode === 'time' ? t('dpNow') : t('dpToday')}</button>
      {#if mode === 'datetime'}<button type="button" class="ghost small" onclick={now}>{t('dpNow')}</button>{/if}
      <button type="button" class="ghost small" onclick={clear}>{t('dpClear')}</button>
      <button type="button" class="primary small" onclick={close}>{t('done')}</button>
    </div>
  </div>
{/if}

<style>
  .dp { display: flex; gap: 0.3rem; align-items: center; min-width: 0; }
  .dp input { flex: 1; min-width: 0; }
  .dp-btn { display: grid; place-items: center; width: 2rem; height: 2rem; padding: 0; border-radius: 9px; border: 1px solid var(--line); background: var(--surface); color: var(--muted); flex: none; }
  .dp-btn:hover { color: var(--ink); border-color: var(--accent); }
  .dp-scrim { position: fixed; inset: 0; z-index: 90; }
  .dp-pop { position: fixed; z-index: 91; width: 17.5rem; padding: 0.7rem; border-radius: 16px; background: var(--surface); border: 1px solid var(--line); box-shadow: var(--shadow); }
  .dp-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 0.4rem; }
  .dp-title { display: flex; align-items: center; gap: 0.2rem; font-weight: 600; }
  .dp-year { border: 0; background: none; color: var(--muted); padding: 0 0.25rem; font-size: 1rem; }
  .dp-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; }
  .dp-dow { text-align: center; font-size: 0.72rem; color: var(--muted); padding: 0.2rem 0; }
  .dp-day { aspect-ratio: 1; display: grid; place-items: center; border: 0; border-radius: 50%; background: none; color: var(--ink); font-size: 0.86rem; padding: 0; transition: background 0.12s; }
  .dp-day:hover { background: color-mix(in srgb, var(--accent) 16%, transparent); }
  .dp-day.out { color: var(--muted); opacity: 0.55; }
  .dp-day.today { box-shadow: inset 0 0 0 1.5px var(--accent); }
  .dp-day.sel { background: var(--accent); color: var(--on-accent, #fff); opacity: 1; }
  .dp-time { display: flex; align-items: center; justify-content: center; gap: 0.5rem; margin-top: 0.5rem; direction: ltr; }
  .dp-spin { display: grid; justify-items: center; }
  .dp-spin button { border: 0; background: none; color: var(--muted); padding: 0 0.6rem; line-height: 1; }
  .dp-spin input { width: 2.6rem; text-align: center; font-size: 1.2rem; padding: 0.15rem; }
  .dp-foot { display: flex; gap: 0.3rem; justify-content: flex-end; margin-top: 0.6rem; }
</style>
