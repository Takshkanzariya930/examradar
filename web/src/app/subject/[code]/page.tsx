import Link from "next/link";
import { notFound } from "next/navigation";
import { getPapers, getSubject, getSubjects, paperLabel, unitNamesOf } from "@/lib/data";
import { repeatedQuestions, topicStats, unitHeatmap } from "@/lib/scoring";
import { backtest } from "@/lib/backtest";
import SubjectDashboard from "@/components/SubjectDashboard";

export function generateStaticParams() {
  return getSubjects().map((s) => ({ code: s.code }));
}

export async function generateMetadata({ params }: PageProps<"/subject/[code]">) {
  const s = getSubject((await params).code);
  return { title: s ? `${s.name} (${s.code}): hot topics · ExamRadar` : "ExamRadar" };
}

export default async function SubjectPage({ params }: PageProps<"/subject/[code]">) {
  const { code } = await params;
  const subject = getSubject(code);
  if (!subject) notFound();
  const papers = getPapers(code);

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 space-y-12">
      <section className="print:hidden">
        <Link href="/" className="text-sm text-muted hover:text-ink">← All subjects</Link>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-xs text-muted">GTU {subject.code} · Semester {subject.semester}</p>
            <h1 className="text-3xl font-semibold tracking-tight mt-1">{subject.name}</h1>
            <p className="text-muted mt-1 text-sm">
              Based on {papers.length} papers ({paperLabel(papers[0])} to {paperLabel(papers[papers.length - 1])}),{" "}
              {papers.reduce((n, p) => n + p.questions.length, 0)} questions
            </p>
          </div>
          <a href="#practice" className="rounded-lg bg-accent text-white px-5 py-3 font-medium hover:opacity-90">
            Practice &amp; test yourself
          </a>
        </div>
      </section>
      <SubjectDashboard
        subject={subject}
        stats={topicStats(subject, papers)}
        heat={unitHeatmap(subject, papers)}
        repeats={repeatedQuestions(subject, papers).slice(0, 8)}
        unitNames={unitNamesOf(subject)}
        backtest={backtest(subject, papers)}
        papers={papers.length}
      />
    </div>
  );
}
