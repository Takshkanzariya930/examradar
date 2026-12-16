"use client";

// A student's results per topic, built up across tests (kept in this browser only).

export interface TopicResult { at: number; ratio: number }
export type Mastery = Record<string, { unitId: string; results: TopicResult[] }>;
/** The slim view of a predicted topic that the progress panel needs. */
export interface LikelyTopic { topic: string; unitId: string; score: number }

const KEEP = 3; // mastery = average of the last 3 results for a topic
const key = (code: string) => `examradar:mastery:${code}`;

export function loadMastery(code: string): Mastery {
  try {
    return JSON.parse(localStorage.getItem(key(code)) ?? "{}");
  } catch {
    return {};
  }
}

export function recordResults(code: string, slots: { topic: string; unitId: string; score: number; marks: number }[]): Mastery {
  const m = loadMastery(code);
  const at = Date.now();
  // One result per topic per test: questions on the same topic are added up.
  const byTopic = new Map<string, { unitId: string; score: number; marks: number }>();
  for (const s of slots) {
    if (!s.marks) continue;
    const t = byTopic.get(s.topic) ?? { unitId: s.unitId, score: 0, marks: 0 };
    t.score += s.score; t.marks += s.marks;
    byTopic.set(s.topic, t);
  }
  for (const [topic, t] of byTopic) {
    const e = m[topic] ?? { unitId: t.unitId, results: [] };
    e.results = [{ at, ratio: t.score / t.marks }, ...e.results].slice(0, KEEP);
    m[topic] = e;
  }
  localStorage.setItem(key(code), JSON.stringify(m));
  return m;
}

export function clearMastery(code: string) {
  localStorage.removeItem(key(code));
}

export const masteryOf = (m: Mastery, topic: string): number | null => {
  const r = m[topic]?.results;
  return r?.length ? r.reduce((s, x) => s + x.ratio, 0) / r.length : null;
};

export const WEAK_BELOW = 0.6;
const TOP = 15;

/**
 * Readiness = how much of the likely exam you have shown you can answer:
 * mastery of the top predicted topics, weighted by how likely each one is. Untested topics count as 0.
 */
export function progressSummary(m: Mastery, likely: LikelyTopic[]) {
  const top = likely.slice(0, TOP);
  const weight = top.reduce((s, t) => s + t.score, 0) || 1;
  const readiness = top.reduce((s, t) => s + t.score * (masteryOf(m, t.topic) ?? 0), 0) / weight;
  const tested = top.filter((t) => masteryOf(m, t.topic) !== null).length;

  const scoreOf = new Map(likely.map((t) => [t.topic, t.score]));
  const weak = Object.entries(m)
    .map(([topic, e]) => ({ topic, unitId: e.unitId, mastery: masteryOf(m, topic) ?? 0, likelihood: scoreOf.get(topic) ?? 0 }))
    .filter((t) => t.mastery < WEAK_BELOW)
    // Weakest AND most likely first: that is where revision earns the most marks.
    .sort((a, b) => (1 - b.mastery) * (b.likelihood + 10) - (1 - a.mastery) * (a.likelihood + 10));
  const untested = top.filter((t) => masteryOf(m, t.topic) === null);
  return { readiness, tested, topCount: top.length, weak, untested };
}

/** Topics for a drill: the weakest likely topics, topped up with likely topics not tested yet. */
export function drillTopics(m: Mastery, likely: LikelyTopic[], n = 3): string[] {
  const { weak, untested } = progressSummary(m, likely);
  return [...weak.map((w) => w.topic), ...untested.map((u) => u.topic)].slice(0, n);
}
