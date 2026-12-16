import { paperLabel, sortPapers, type Paper, type Question, type Subject } from "./types";

export interface TopicStat {
  topic: string;
  unitId: string;
  score: number; // 0-100
  label: "Very likely" | "Likely" | "Possible" | "Rare";
  papersAsked: number;
  totalPapers: number;
  recentAsked: number; // in the last RECENT papers
  marksPerPaper: number;
  lastAsked: string | null;
  questions: { text: string; marks: number; paper: string }[];
  reason: string;
}

const RECENT = 5;
const DECAY = 0.6; // weight of each older paper relative to the next newer one

/** OR alternatives are optional for students, so they count half. */
export const effMarks = (q: Question) => (q.is_or ? q.marks / 2 : q.marks);

export function labelFor(score: number): TopicStat["label"] {
  if (score >= 65) return "Very likely";
  if (score >= 45) return "Likely";
  if (score >= 25) return "Possible";
  return "Rare";
}

/** Weights of the likelihood score. Checked with the backtest in backtest.ts. */
export const WEIGHTS = { recency: 0.05, freq: 0.3, marks: 0.65, decay: DECAY };
export type Weights = typeof WEIGHTS;

export function topicStats(subject: Subject, allPapers: Paper[], w: Weights = WEIGHTS): TopicStat[] {
  const papers = sortPapers(allPapers);
  const n = papers.length;
  const weights = papers.map((_, i) => w.decay ** (n - 1 - i)); // newest paper = 1
  const weightSum = weights.reduce((a, b) => a + b, 0);

  const stats: TopicStat[] = [];
  for (const unit of subject.units) {
    for (const topic of unit.topics) {
      let papersAsked = 0, recentAsked = 0, weighted = 0, marks = 0;
      let lastAsked: string | null = null;
      const qs: TopicStat["questions"] = [];
      papers.forEach((p, i) => {
        const hits = p.questions.filter((q) => q.topic === topic);
        if (!hits.length) return;
        papersAsked++;
        weighted += weights[i];
        if (i >= n - RECENT) recentAsked++;
        lastAsked = paperLabel(p);
        for (const q of hits) {
          marks += effMarks(q);
          qs.push({ text: q.text, marks: q.marks, paper: paperLabel(p) });
        }
      });

      const freq = n ? papersAsked / n : 0;
      const recency = weightSum ? weighted / weightSum : 0;
      const marksPerPaper = n ? marks / n : 0;
      const score = Math.round(100 * (w.recency * recency + w.freq * freq + w.marks * Math.min(marksPerPaper / 10, 1)));

      const parts = [`Asked in ${papersAsked}/${n} papers`];
      if (papersAsked) {
        parts.push(`${recentAsked} of last ${Math.min(RECENT, n)}`, `~${marksPerPaper.toFixed(1)} marks/paper`, `last: ${lastAsked}`);
      }
      stats.push({
        topic, unitId: unit.id, score, label: labelFor(score), papersAsked, totalPapers: n,
        recentAsked, marksPerPaper, lastAsked, questions: qs.reverse(), reason: parts.join(" · "),
      });
    }
  }
  return stats.sort((a, b) => b.score - a.score);
}

/** Marks asked from each unit in each paper (for the heatmap). */
export function unitHeatmap(subject: Subject, allPapers: Paper[]) {
  const papers = sortPapers(allPapers);
  return {
    papers: papers.map(paperLabel),
    rows: subject.units.map((u) => ({
      unitId: u.id,
      name: u.name,
      cells: papers.map((p) => p.questions.filter((q) => q.unit_id === u.id).reduce((s, q) => s + effMarks(q), 0)),
    })),
  };
}

// ---------- repeated questions ----------
const STOP = new Set("a an the of in on and or to is are what explain describe discuss write short note with example examples its it how why define differentiate between compare give list detail brief briefly suitable using for by any".split(" "));
const tokens = (s: string) => new Set(s.toLowerCase().replace(/[^a-z0-9/ ]/g, " ").split(/\s+/).filter((w) => w.length > 1 && !STOP.has(w)));
function jaccard(a: Set<string>, b: Set<string>) {
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter || 1);
}

export type HeatData = ReturnType<typeof unitHeatmap>;

export interface RepeatGroup {
  text: string;
  topic: string;
  marks: number;
  papers: string[];
}

/** Groups near-identical questions asked in different papers. */
export function repeatedQuestions(subject: Subject, allPapers: Paper[], min = 3): RepeatGroup[] {
  const items: { q: Question; paper: string; tok: Set<string> }[] = [];
  sortPapers(allPapers).forEach((p: Paper) =>
    p.questions.forEach((q) => items.push({ q, paper: paperLabel(p), tok: tokens(q.text) })),
  );
  const used = new Array(items.length).fill(false);
  const groups: RepeatGroup[] = [];
  for (let i = 0; i < items.length; i++) {
    if (used[i] || items[i].tok.size === 0) continue;
    const members = [i];
    for (let j = i + 1; j < items.length; j++) {
      if (used[j] || items[j].q.topic !== items[i].q.topic) continue;
      if (jaccard(items[i].tok, items[j].tok) >= 0.5) members.push(j);
    }
    const papers = [...new Set(members.map((m) => items[m].paper))];
    if (papers.length >= min) {
      members.forEach((m) => (used[m] = true));
      const shortest = members.map((m) => items[m].q).sort((a, b) => a.text.length - b.text.length)[0];
      groups.push({ text: shortest.text, topic: shortest.topic, marks: Math.max(...members.map((m) => items[m].q.marks)), papers });
    }
  }
  return groups.sort((a, b) => b.papers.length - a.papers.length);
}
