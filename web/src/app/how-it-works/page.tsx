import Link from "next/link";

export const metadata = { title: "How it works · ExamRadar" };

const STEPS = [
  {
    h: "1. Read the papers",
    p: "GTU past papers (PDF, including scanned copies) are processed with Adaption's Forge, which turns unstructured documents into structured rows. Each question gets its number, part, OR status, text and marks.",
  },
  {
    h: "2. Map to the syllabus",
    p: "Every question is tagged with a syllabus unit, a topic and a question type (theory, compare, numerical, program, diagram) using Adaption models with strict JSON output.",
  },
  {
    h: "3. Predict hot topics",
    p: "Each topic's likelihood score is transparent: 65% marks (average marks it carries per paper, capped at 10), 30% frequency (share of papers it appeared in), 5% recency (newer papers weigh more, each older paper ×0.6). OR choices count half.",
  },
  {
    h: "4. Test the predictions on real exams (backtest)",
    p: "For every past exam, ExamRadar predicts topics using only the papers before it, then checks how many of that exam's marks its top 10 topics covered. Across 21 GTU exams in 3 subjects, the top 10 covered about 50% of the marks, against 28% for 10 random topics. The weights above were chosen this way, and cross-checked by tuning on two subjects and testing on the third, so they are not fitted to one subject.",
  },
  {
    h: "5. Find repeated questions",
    p: "Questions inside the same topic are compared by keyword overlap, and near-identical questions asked in 3 or more papers are grouped together.",
  },
  {
    h: "6. Generate practice papers",
    p: "An Adaption-hosted model writes a fresh paper in the exact GTU 70-mark structure. It is grounded in the topic statistics and real past questions as style examples, and every question carries its reason.",
  },
  {
    h: "7. Model answers",
    p: "Answers are sized to the marks: about 100 words for 3 marks, 150–200 for 4, and 350–450 for 7, with diagrams, code or step-by-step numericals where needed.",
  },
  {
    h: "8. Test yourself, then fix your weak topics",
    p: "Take a paper as a timed test and an AI examiner marks each answer with covered and missing points. Results build up per topic in your browser: ExamRadar shows your exam readiness (your marks on the 15 most likely topics, weighted by likelihood) and your weakest topics, and one click makes a short drill on exactly those.",
  },
];

export default function HowItWorks() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-12">
      <Link href="/" className="text-sm text-muted hover:text-ink">← Home</Link>
      <h1 className="text-3xl font-semibold tracking-tight mt-3">How ExamRadar works</h1>
      <p className="text-muted mt-2">No black box: you can see why every topic is ranked where it is.</p>
      <ol className="mt-8 space-y-6">
        {STEPS.map((s) => (
          <li key={s.h} className="rounded-xl border border-line bg-card p-5">
            <h2 className="font-semibold">{s.h}</h2>
            <p className="text-sm text-muted mt-1.5 leading-relaxed">{s.p}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
