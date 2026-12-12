// Presentational dashboard shared by built-in subjects (server-rendered) and
// student-added subjects (rendered in the browser from localStorage).
import type { HeatData, RepeatGroup, TopicStat } from "@/lib/scoring";
import type { Paper, Subject } from "@/lib/types";
import HotTopics from "./HotTopics";
import Heatmap from "./Heatmap";
import PaperGenerator from "./PaperGenerator";

interface Props {
  subject: Subject;
  stats: TopicStat[];
  heat: HeatData;
  repeats: RepeatGroup[];
  unitNames: Record<string, string>;
  /** Present for student-added subjects: the API needs the data because the server doesn't store it. */
  custom?: { subject: Subject; papers: Paper[] };
}

export default function SubjectDashboard({ subject, stats, heat, repeats, unitNames, custom }: Props) {
  return (
    <>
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
              {!repeats.length && <li className="text-sm text-muted">No repeated questions found yet.</li>}
            </ul>
          </div>
        </div>
      </section>

      <section id="practice" className="scroll-mt-20">
        <PaperGenerator code={subject.code} name={subject.name} unitNames={unitNames} custom={custom} />
      </section>
    </>
  );
}
