import type { Paper, Subject } from "./types";

// Student-added subjects are sent by the browser, so the server checks their size and
// shape before using them in a prompt.

const MAX_PAPERS = 20, MAX_QUESTIONS = 600, MAX_UNITS = 15, MAX_TOPICS = 300, MAX_TEXT = 1500;

const str = (x: unknown, max: number) => (typeof x === "string" ? x.slice(0, max) : "");

export function cleanCustom(raw: unknown): { subject: Subject; papers: Paper[] } | null {
  if (!raw || typeof raw !== "object") return null;
  const { subject, papers } = raw as { subject?: Subject; papers?: Paper[] };
  if (!subject || !Array.isArray(subject.units) || !Array.isArray(papers)) return null;
  if (!papers.length || papers.length > MAX_PAPERS || !subject.units.length || subject.units.length > MAX_UNITS) return null;

  const units = subject.units.map((u) => ({
    id: str(u?.id, 10),
    name: str(u?.name, 120),
    topics: Array.isArray(u?.topics) ? u.topics.map((t) => str(t, 150)).filter(Boolean).slice(0, 40) : [],
  }));
  if (units.reduce((n, u) => n + u.topics.length, 0) > MAX_TOPICS) return null;

  let count = 0;
  const cleanPapers: Paper[] = [];
  for (const p of papers) {
    if (!p || !Array.isArray(p.questions)) return null;
    count += p.questions.length;
    if (count > MAX_QUESTIONS) return null;
    cleanPapers.push({
      session: p.session === "Summer" ? "Summer" : "Winter",
      year: Number.isInteger(p.year) ? p.year : 0,
      file: str(p.file, 200),
      questions: p.questions.map((q) => ({
        q: Number(q?.q) || 0,
        part: str(q?.part, 4),
        is_or: !!q?.is_or,
        text: str(q?.text, MAX_TEXT),
        marks: Math.max(0, Math.min(14, Number(q?.marks) || 0)),
        unit_id: str(q?.unit_id, 10),
        topic: str(q?.topic, 150),
        type: q?.type ?? "theory",
      })),
    });
  }
  return {
    subject: { code: str(subject.code, 40), name: str(subject.name, 120) || "My subject", units },
    papers: cleanPapers,
  };
}

/** GTU questions are 3, 4 or 7 marks; anything else is treated as 4. */
export const cleanMarks = (m: unknown) => ([3, 4, 7].includes(Number(m)) ? Number(m) : 4);
