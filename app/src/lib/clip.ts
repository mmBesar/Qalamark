// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 mmBesar
//
// Reading the clipboard for the Paste buttons. A page may not read it by itself in every web view (the Linux app's
// is one), so there the app asks the system; elsewhere the page asks the browser.

import { inShell, onAndroid } from './vault.ts';

export async function readClipboard(): Promise<string> {
  if (inShell() && !onAndroid()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const t = await invoke<string>('clipboard_text');
      if (t) return t;
    } catch { /* not on Linux, or no text there: try the page's own way */ }
  }
  try {
    return await navigator.clipboard.readText();
  } catch {
    return '';
  }
}
