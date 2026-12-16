// "Does this actually work?" — shows how the predictions did on exams that already happened.
import type { Backtest } from "@/lib/backtest";

const pct = (x: number) => `${Math.round(x * 100)}%`;

export default function BacktestCard({ bt, papers }: { bt: Backtest | null; papers: number }) {
  if (!bt) {
    return (
      <section className="rounded-xl border border-line bg-card p-5 text-sm text-muted print:hidden">
        <span className="font-medium text-ink">Accuracy check:</span> needs at least 5 papers ({papers} so far). With more papers,
        ExamRadar tests its own predictions on your past exams.
      </section>
    );
  }
  const lift = bt.avgRandom ? bt.avgCoverage / bt.avgRandom : 0;
  return (
    <section className="rounded-xl border border-accent/25 bg-accent-soft/40 p-5 print:hidden">
      <div className="flex flex-wrap items-start gap-x-10 gap-y-4">
        <div className="max-w-md">
          <p className="text-xs font-semibold uppercase tracking-wider text-accent">Does it work? Tested on {bt.rows.length} past exams</p>
          <p className="mt-2 text-sm">
            Before each exam, we predicted topics using <b>only the papers before it</b>. Studying just our top {bt.k} topics
            (of {bt.totalTopics}) would have covered:
          </p>
          <div className="mt-3 flex items-end gap-6">
            <div>
              <p className="text-4xl font-semibold tabular-nums text-accent">{pct(bt.avgCoverage)}</p>
              <p className="text-xs text-muted">of the marks, on average</p>
            </div>
            <div>
              <p className="text-2xl font-semibold tabular-nums text-muted">{pct(bt.avgRandom)}</p>
              <p className="text-xs text-muted">{bt.k} random topics</p>
            </div>
            {lift >= 1.1 && (
              <p className="text-sm font-medium pb-1">{lift.toFixed(1)}× better than guessing</p>
            )}
          </div>
          <p className="mt-2 text-xs text-muted">On average {bt.avgHits.toFixed(1)} of the {bt.k} predicted topics were asked.</p>
        </div>

        <div className="flex-1 min-w-64">
          <p className="text-xs text-muted mb-2">Marks covered by the top {bt.k}, exam by exam (dashed line = random)</p>
          <div className="flex items-end gap-1.5 h-28 relative" role="img" aria-label={`Coverage per exam: ${bt.rows.map((r) => `${r.paper} ${pct(r.coverage)}`).join(", ")}`}>
            <div className="absolute inset-x-0 border-t border-dashed border-ink/30" style={{ bottom: `${bt.avgRandom * 100}%` }} />
            {bt.rows.map((r) => (
              <div key={r.paper} className="flex-1 flex flex-col items-center justify-end h-full" title={`${r.paper}: ${pct(r.coverage)} of marks, ${r.hits}/${bt.k} topics asked (predicted from ${r.trainedOn} older papers)`}>
                <span className="text-[10px] tabular-nums text-muted">{pct(r.coverage)}</span>
                <div className="w-full rounded-t bg-accent/80" style={{ height: `${r.coverage * 100}%` }} />
              </div>
            ))}
          </div>
          <div className="flex gap-1.5 mt-1">
            {bt.rows.map((r) => <span key={r.paper} className="flex-1 text-center text-[10px] text-muted">{r.paper}</span>)}
          </div>
        </div>
      </div>
    </section>
  );
}
