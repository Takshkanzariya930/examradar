import Link from "next/link";
import { notFound } from "next/navigation";
import { getPapers, getSubject, getSubjects, paperLabel } from "@/lib/data";
import { repeatedQuestions, topicStats, unitHeatmap } from "@/lib/scoring";
import HotTopics from "@/components/HotTopics";
import Heatmap from "@/components/Heatmap";
import PaperGenerator from "@/components/PaperGenerator";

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
  const stats = topicStats(subject);
  const heat = unitHeatmap(subject);
  const repeats = repeatedQuestions(subject).slice(0, 8);
  const unitNames = Object.fromEntries(subject.units.map((u) => [u.id, u.name]));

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
            Generate practice paper
          </a>
        </div>
      </section>

      <section className="grid lg:grid-cols-5 gap-8 print:hidden">
        <div className="lg:col-span-3">
          <h2 className="text-lg font-semibold">Predicted hot topics</h2>
          <p className="text-sm text-muted mb-4">
            Score = how often it is asked (35%) + how recently (45%) + how many marks (20%). Click a topic to see its past questions.
          </p>
          <HotTopics stats={stats} unitNames={unitNames} />
        </div>
        <div className="lg:col-span-2 space-y-8">
          <div>
            <h2 className="text-lg font-semibold">Marks by unit, paper by paper</h2>
            <p className="text-sm text-muted mb-4">Darker = more marks. OR choices count half.</p>
            <Heatmap data={heat} />
          </div>
          <div>
            <h2 className="text-lg font-semibold">Most repeated questions</h2>
            <p className="text-sm text-muted mb-3">Asked again and again: prepare these first.</p>
            <ul className="space-y-2">
              {repeats.map((r) => (
                <li key={r.text} className="rounded-lg border border-line bg-card p-3">
                  <p className="text-sm">{r.text}</p>
                  <p className="text-xs text-muted mt-1.5">
                    <span className="font-medium text-accent">{r.papers.length}× asked</span> · {r.papers.join(", ")} · {r.marks}m
                  </p>
                </li>
              ))}
              {!repeats.length && <li className="text-sm text-muted">No exact repeats found.</li>}
            </ul>
          </div>
        </div>
      </section>

      <section id="practice" className="scroll-mt-20">
        <PaperGenerator code={subject.code} name={subject.name} unitNames={unitNames} />
      </section>
    </div>
  );
}
