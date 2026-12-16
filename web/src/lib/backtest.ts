// Backtest: would ExamRadar's predictions have worked on exams that already happened?
// For every paper (after the first few), rank topics using ONLY the older papers,
// then check how many of that exam's marks the top-K predicted topics covered.
// Pure functions: safe on the server and in the browser.

import { effMarks, topicStats, WEIGHTS, type Weights } from "./scoring";
import { paperLabel, sortPapers, type Paper, type Subject } from "./types";

export interface BacktestRow {
  paper: string; // exam being predicted, e.g. "W2025"
  trainedOn: number; // older papers used for the prediction
  coverage: number; // share of the exam's marks from the top-K topics (0-1)
  randomCoverage: number; // expected share for K topics picked at random (0-1)
  hits: number; // how many of the top-K topics appeared in the exam
}

export interface Backtest {
  k: number;
  totalTopics: number;
  rows: BacktestRow[];
  avgCoverage: number;
  avgRandom: number;
  avgHits: number;
}

/** Need at least this many older papers before a prediction is scored. */
export const MIN_TRAIN = 4;

export function backtest(subject: Subject, allPapers: Paper[], k = 10, w: Weights = WEIGHTS): Backtest | null {
  const papers = sortPapers(allPapers);
  const totalTopics = subject.units.reduce((n, u) => n + u.topics.length, 0);
  if (!totalTopics) return null;
  const kk = Math.min(k, totalTopics);
  const rows: BacktestRow[] = [];

  for (let i = MIN_TRAIN; i < papers.length; i++) {
    const exam = papers[i];
    const total = exam.questions.reduce((s, q) => s + effMarks(q), 0);
    if (!total) continue;
    const top = new Set(topicStats(subject, papers.slice(0, i), w).slice(0, kk).map((s) => s.topic));
    const covered = exam.questions.filter((q) => top.has(q.topic)).reduce((s, q) => s + effMarks(q), 0);
    const asked = new Set(exam.questions.map((q) => q.topic));
    rows.push({
      paper: paperLabel(exam),
      trainedOn: i,
      coverage: covered / total,
      // Picking K of T topics at random covers each topic with chance K/T, so K/T of the marks on average.
      randomCoverage: kk / totalTopics,
      hits: [...top].filter((t) => asked.has(t)).length,
    });
  }
  if (!rows.length) return null;
  const avg = (f: (r: BacktestRow) => number) => rows.reduce((s, r) => s + f(r), 0) / rows.length;
  return { k: kk, totalTopics, rows, avgCoverage: avg((r) => r.coverage), avgRandom: avg((r) => r.randomCoverage), avgHits: avg((r) => r.hits) };
}
