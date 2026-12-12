import questionsJson from "@/data/questions.json";
import syllabusJson from "@/data/syllabus.json";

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
  folder: string;
  semester: number;
  units: Unit[];
}

const papersByCode = questionsJson as unknown as Record<string, Paper[]>;
const subjects = (syllabusJson as { subjects: Subject[] }).subjects;

export const paperLabel = (p: Pick<Paper, "session" | "year">) => `${p.session === "Summer" ? "S" : "W"}${p.year}`;

/** Oldest first. */
export function getPapers(code: string): Paper[] {
  return [...(papersByCode[code] ?? [])].sort(
    (a, b) => a.year - b.year || (a.session === "Winter" ? 1 : 0) - (b.session === "Winter" ? 1 : 0),
  );
}

export function getSubjects(): Subject[] {
  return subjects;
}

export function getSubject(code: string): Subject | undefined {
  return subjects.find((s) => s.code === code);
}

export function unitName(subject: Subject, unitId: string) {
  return subject.units.find((u) => u.id === unitId)?.name ?? unitId;
}
