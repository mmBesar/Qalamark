// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 mmBesar
//
// Open a web address in the person's own browser: the native Linux app asks the system, the Android app sends an intent,
// the web page opens a new tab.
import { inShell, onAndroid } from './vault.ts';

export const isWebAddress = (u: string): boolean => /^(https?:\/\/|mailto:)/i.test(u.trim());

export async function openUrl(url: string): Promise<boolean> {
  const u = url.trim();
  if (!isWebAddress(u) && !/^tel:/i.test(u)) return false;
  try {
    if (onAndroid()) {
      const b = (window as unknown as { QalamarkAndroid?: { openUrl?(u: string): boolean } }).QalamarkAndroid;
      if (b?.openUrl) return b.openUrl(u);
    } else if (inShell()) {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('open_url', { url: u });
      return true;
    }
  } catch { /* fall back to the page */ }
  return !!window.open(u, '_blank', 'noopener');
}
