// Shared types and pure helpers: safe to import from client components.

export type QType = "theory" | "compare" | "numerical" | "program" | "diagram";

export interface Question {
  q: number;
  part: string;
  is_or: boolean;
  text: string;
  marks: number;
  unit_id: string;
  topic: string;
  type: QType;
}

export interface Paper {
  session: "Summer" | "Winter";
  year: number;
  file: string;
  questions: Question[];
}

export interface Unit {
  id: string;
  name: string;
  topics: string[];
}

export interface Subject {
  code: string;
  name: string;
  folder?: string;
  semester?: number;
  units: Unit[];
}

/** A subject the student added themselves (kept in localStorage). */
export interface CustomSubject {
  id: string; // "custom-xxxx"
  subject: Subject;
  papers: Paper[];
  createdAt: number;
}

export const paperLabel = (p: Pick<Paper, "session" | "year">) => `${p.session === "Summer" ? "S" : "W"}${p.year}`;

/** Oldest first; Summer before Winter in the same year. */
export function sortPapers(papers: Paper[]): Paper[] {
  return [...papers].sort(
    (a, b) => a.year - b.year || (a.session === "Winter" ? 1 : 0) - (b.session === "Winter" ? 1 : 0),
  );
}

export function unitNamesOf(subject: Subject): Record<string, string> {
  return Object.fromEntries(subject.units.map((u) => [u.id, u.name]));
}
