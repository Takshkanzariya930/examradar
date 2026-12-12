import questionsJson from "@/data/questions.json";
import syllabusJson from "@/data/syllabus.json";
import { sortPapers, type Paper, type Subject } from "./types";

export * from "./types";

const papersByCode = questionsJson as unknown as Record<string, Paper[]>;
const subjects = (syllabusJson as { subjects: Subject[] }).subjects;

/** Built-in subject papers, oldest first. */
export function getPapers(code: string): Paper[] {
  return sortPapers(papersByCode[code] ?? []);
}

export function getSubjects(): Subject[] {
  return subjects;
}

export function getSubject(code: string): Subject | undefined {
  return subjects.find((s) => s.code === code);
}
