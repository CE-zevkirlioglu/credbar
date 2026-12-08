// Fuzzy (subsequence) search over non-sensitive fields only (spec §5.3).

import type { EntrySummary, EnvironmentSummary } from "./types";

export interface ListItem {
  entry: EntrySummary;
  env: EnvironmentSummary;
  score: number;
}

const fold = (s: string) => s.toLocaleLowerCase("tr").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ı/g, "i");

/**
 * Scores how well `query` matches `text`. Returns 0 for no match.
 * Contiguous substring matches score highest, then word-start matches,
 * then plain subsequence matches with fewer gaps.
 */
export function fuzzyScore(query: string, text: string): number {
  if (!query) return 1;
  const q = fold(query);
  const t = fold(text);
  if (!t) return 0;
  const idx = t.indexOf(q);
  if (idx >= 0) {
    const wordStart = idx === 0 || /[\s\-_@./]/.test(t[idx - 1] ?? "");
    return 100 + (wordStart ? 40 : 0) - Math.min(idx, 30) + (t.length === q.length ? 30 : 0);
  }
  let ti = 0;
  let gaps = 0;
  let last = -1;
  for (const ch of q) {
    const found = t.indexOf(ch, ti);
    if (found < 0) return 0;
    if (last >= 0 && found > last + 1) gaps += found - last - 1;
    last = found;
    ti = found + 1;
  }
  return Math.max(1, 60 - gaps * 2);
}

function haystacks(e: EntrySummary): [string, number][] {
  return [
    [e.label, 1.0],
    [e.fields.username ?? "", 0.9],
    [e.fields.role ?? "", 0.7],
    [e.tags.join(" "), 0.7],
    [e.notes, 0.5],
  ];
}

export function scoreEntry(query: string, e: EntrySummary): number {
  let best = 0;
  for (const [text, weight] of haystacks(e)) {
    const s = fuzzyScore(query, text) * weight;
    if (s > best) best = s;
  }
  return best;
}

const time = (s: string | null) => (s ? Date.parse(s) || 0 : 0);

/** Pinned first, then most recently copied, then alphabetical. */
export function compareEntries(a: EntrySummary, b: EntrySummary): number {
  if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
  const d = time(b.lastCopiedAt) - time(a.lastCopiedAt);
  if (d !== 0) return d;
  return a.label.localeCompare(b.label, "tr");
}

export function listItems(envs: EnvironmentSummary[], activeEnvId: string | null, query: string): ListItem[] {
  const q = query.trim();
  if (!q) {
    const env = envs.find((e) => e.id === activeEnvId);
    if (!env) return [];
    return [...env.entries].sort(compareEntries).map((entry) => ({ entry, env, score: 0 }));
  }
  const items: ListItem[] = [];
  for (const env of envs) {
    for (const entry of env.entries) {
      const score = scoreEntry(q, entry);
      if (score > 0) items.push({ entry, env, score });
    }
  }
  return items.sort((a, b) => {
    // Results from the active environment get a small boost.
    const sa = a.score + (a.env.id === activeEnvId ? 5 : 0);
    const sb = b.score + (b.env.id === activeEnvId ? 5 : 0);
    return sb - sa || compareEntries(a.entry, b.entry);
  });
}
