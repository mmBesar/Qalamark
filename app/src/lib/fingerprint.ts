// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 mmBesar

/** A short fingerprint of a note's text (line endings and trailing space do not count). */
export function fingerprint(text: string): number {
  const t = text.replace(/\r\n/g, '\n').trimEnd();
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619);
  return h >>> 0;
}
