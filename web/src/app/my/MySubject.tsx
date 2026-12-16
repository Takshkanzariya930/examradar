"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { deleteCustom, loadCustom } from "@/lib/customStore";
import { repeatedQuestions, topicStats, unitHeatmap } from "@/lib/scoring";
import { backtest } from "@/lib/backtest";
import { paperLabel, sortPapers, unitNamesOf, type CustomSubject } from "@/lib/types";
import SubjectDashboard from "@/components/SubjectDashboard";

export default function MySubject() {
  const id = useSearchParams().get("id");
  const router = useRouter();
  const [all, setAll] = useState<CustomSubject[] | null>(null);

  // Saved subjects live in localStorage, so they can only be read after mount.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setAll(loadCustom()), []);

  const current = all?.find((s) => s.id === id);
  const view = useMemo(() => {
    if (!current) return null;
    const { subject } = current;
    const papers = sortPapers(current.papers);
    return {
      papers,
      stats: topicStats(subject, papers),
      heat: unitHeatmap(subject, papers),
      repeats: repeatedQuestions(subject, papers, papers.length < 5 ? 2 : 3).slice(0, 8),
      unitNames: unitNamesOf(subject),
      backtest: backtest(subject, papers),
    };
  }, [current]);

  if (all === null) return <p className="mx-auto max-w-6xl px-5 py-10 text-muted">Loading…</p>;

  if (!current || !view) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-12">
        <h1 className="text-3xl font-semibold tracking-tight">My subjects</h1>
        <p className="text-muted mt-2">Subjects you added are saved in this browser.</p>
        <ul className="mt-6 space-y-3">
          {all.map((s) => (
            <li key={s.id}>
              <Link href={`/my?id=${s.id}`} className="block rounded-xl border border-line bg-card p-4 hover:border-accent/50">
                <span className="font-medium">{s.subject.name}</span>
                <span className="text-sm text-muted"> · {s.papers.length} papers</span>
              </Link>
            </li>
          ))}
          {!all.length && <li className="text-muted">You haven&apos;t added a subject yet.</li>}
        </ul>
        <Link href="/add" className="mt-6 inline-block rounded-lg bg-accent text-white px-5 py-3 font-medium">+ Add a subject</Link>
      </div>
    );
  }

  const { subject } = current;
  const { papers } = view;
  return (
    <div className="mx-auto max-w-6xl px-5 py-10 space-y-12">
      <section className="print:hidden">
        <Link href="/my" className="text-sm text-muted hover:text-ink">← My subjects</Link>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-xs text-muted">Your subject{subject.code && !subject.code.startsWith("custom-") ? ` · ${subject.code}` : ""}</p>
            <h1 className="text-3xl font-semibold tracking-tight mt-1">{subject.name}</h1>
            <p className="text-muted mt-1 text-sm">
              Based on {papers.length} paper{papers.length > 1 ? "s" : ""} ({paperLabel(papers[0])} to {paperLabel(papers[papers.length - 1])}),{" "}
              {papers.reduce((n, p) => n + p.questions.length, 0)} questions, {subject.units.length} units mapped by AI
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => { if (confirm(`Delete ${subject.name} from this browser?`)) { deleteCustom(current.id); router.push("/my"); setAll(loadCustom()); } }}
              className="rounded-lg border border-line px-4 py-3 text-sm text-muted hover:text-red-700"
            >
              Delete
            </button>
            <a href="#practice" className="rounded-lg bg-accent text-white px-5 py-3 font-medium hover:opacity-90">Practice &amp; test yourself</a>
          </div>
        </div>
        {papers.length < 4 && (
          <p className="mt-4 rounded-lg bg-amber-50 border border-amber-200 px-4 py-2 text-sm text-amber-900">
            Predictions get much better with 5 or more papers. <Link href="/add" className="underline">Add more papers</Link> by creating the subject again.
          </p>
        )}
      </section>
      <SubjectDashboard
        subject={subject}
        stats={view.stats}
        heat={view.heat}
        repeats={view.repeats}
        unitNames={view.unitNames}
        backtest={view.backtest}
        papers={papers.length}
        custom={{ subject, papers }}
      />
    </div>
  );
}
