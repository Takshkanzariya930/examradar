import Link from "next/link";
import { getPapers, getSubjects, paperLabel } from "@/lib/data";
import { topicStats } from "@/lib/scoring";
import YourSubjects from "@/components/YourSubjects";

export default function Home() {
  const subjects = getSubjects().map((s) => {
    const papers = getPapers(s.code);
    return {
      ...s,
      papers: papers.length,
      questions: papers.reduce((n, p) => n + p.questions.length, 0),
      range: papers.length ? `${paperLabel(papers[0])} to ${paperLabel(papers[papers.length - 1])}` : "",
      top: topicStats(s, papers).slice(0, 3),
    };
  });
  const totalPapers = subjects.reduce((n, s) => n + s.papers, 0);
  const totalQuestions = subjects.reduce((n, s) => n + s.questions, 0);

  return (
    <div>
      <section className="mx-auto max-w-6xl px-5 pt-16 pb-12">
        <p className="text-sm font-medium text-accent mb-3">For GTU engineering students</p>
        <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight max-w-3xl leading-[1.1]">
          Eight years of past papers. One night before the exam. <span className="text-accent">Know what to study.</span>
        </h1>
        <p className="mt-5 text-lg text-muted max-w-2xl">
          ExamRadar reads every past GTU paper, maps each question to the syllabus, predicts the topics most likely to
          come, and writes a fresh practice paper with model answers.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href={`/subject/${subjects[0]?.code}`} className="rounded-lg bg-accent text-white px-5 py-3 font-medium hover:opacity-90">
            Try it: {subjects[0]?.name}
          </Link>
          <Link href="#subjects" className="rounded-lg border border-line bg-card px-5 py-3 font-medium hover:border-ink/30">
            Choose your subject
          </Link>
        </div>
        <dl className="mt-12 grid grid-cols-3 max-w-xl gap-6">
          {[
            [totalPapers, "past papers analysed"],
            [totalQuestions, "questions mapped to syllabus"],
            [subjects.length, "subjects live"],
          ].map(([v, l]) => (
            <div key={l as string}>
              <dt className="text-3xl font-semibold tabular-nums">{v}</dt>
              <dd className="text-sm text-muted">{l}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section id="subjects" className="mx-auto max-w-6xl px-5 pb-20 scroll-mt-20">
        <h2 className="text-xl font-semibold mb-5">Subjects</h2>
        <div className="grid md:grid-cols-3 gap-5">
          {subjects.map((s) => (
            <Link key={s.code} href={`/subject/${s.code}`} className="group rounded-xl border border-line bg-card p-5 hover:border-accent/50 hover:shadow-sm transition">
              <div className="flex items-baseline justify-between">
                <span className="font-mono text-xs text-muted">{s.code} · Sem {s.semester}</span>
                <span className="text-xs text-muted">{s.papers} papers</span>
              </div>
              <h3 className="mt-2 text-lg font-semibold group-hover:text-accent">{s.name}</h3>
              <p className="text-xs text-muted mt-0.5">{s.range}</p>
              <p className="mt-4 text-xs font-medium uppercase tracking-wide text-muted">Hottest topics</p>
              <ul className="mt-2 space-y-1.5">
                {s.top.map((t) => (
                  <li key={t.topic} className="flex items-center justify-between gap-3 text-sm">
                    <span className="truncate">{t.topic}</span>
                    <span className="tabular-nums text-accent font-medium">{t.score}</span>
                  </li>
                ))}
              </ul>
            </Link>
          ))}
          <YourSubjects />
        </div>
      </section>

      <section className="border-t border-line bg-card">
        <div className="mx-auto max-w-6xl px-5 py-14 grid md:grid-cols-4 gap-8">
          {[
            ["1. Read", "Past papers, including scanned PDFs, are turned into clean, structured questions."],
            ["2. Map", "Every question is tagged to a syllabus unit and topic by an AI model trained on GTU papers."],
            ["3. Predict", "Each topic gets a likelihood score from how often, how recently and for how many marks it is asked."],
            ["4. Practise & test", "Generate a GTU-format 70-mark paper on the hot topics, take it as a timed test, and get AI marking with feedback."],
          ].map(([h, p]) => (
            <div key={h}>
              <h3 className="font-semibold">{h}</h3>
              <p className="text-sm text-muted mt-1.5">{p}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
