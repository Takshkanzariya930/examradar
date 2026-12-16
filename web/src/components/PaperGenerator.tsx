"use client";

import { useEffect, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { GeneratedQuestion } from "@/app/api/generate-paper/route";
import type { Grade } from "@/app/api/grade/route";
import type { Paper, Subject } from "@/lib/types";
import { drillTopics, loadMastery, masteryOf, progressSummary, recordResults, clearMastery, type LikelyTopic, type Mastery } from "@/lib/progress";

type Mode = "likely" | "coverage";
type PaperMode = Mode | "drill";
type View = "study" | "test" | "results";
type Async<T> = { status: "loading" } | { status: "done"; value: T } | { status: "error"; error: string };

interface Attempt { at: number; score: number; outOf: number; minutes: number }

const STEPS = ["Ranking topics by likelihood…", "Picking past questions as style examples…", "Writing questions in GTU format…", "Balancing marks across units…"];
const VERDICT_STYLE: Record<Grade["verdict"], string> = {
  Excellent: "bg-emerald-50 text-emerald-800 border-emerald-200",
  Good: "bg-lime-50 text-lime-800 border-lime-200",
  Partial: "bg-amber-50 text-amber-800 border-amber-200",
  Weak: "bg-red-50 text-red-700 border-red-200",
  "Off-topic": "bg-stone-100 text-stone-700 border-stone-200",
};

const slotKey = (q: GeneratedQuestion) => `${q.q}${q.part}`;
const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

async function postJSON<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Something went wrong");
  return data as T;
}

/** Runs async jobs with limited parallelism. */
async function pool<T>(items: T[], limit: number, fn: (item: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(Array.from({ length: Math.min(limit, queue.length) }, async () => {
    while (queue.length) await fn(queue.shift()!);
  }));
}

export default function PaperGenerator({ code, name, unitNames, custom, likely }: {
  code: string;
  name: string;
  unitNames: Record<string, string>;
  custom?: { subject: Subject; papers: Paper[] };
  /** Predicted topics, most likely first (for the progress panel and drills). */
  likely: LikelyTopic[];
}) {
  const [mode, setMode] = useState<Mode>("likely");
  const [paperMode, setPaperMode] = useState<PaperMode>("likely");
  const [notice, setNotice] = useState<string | null>(null);
  const [mastery, setMastery] = useState<Mastery>({});
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [questions, setQuestions] = useState<GeneratedQuestion[] | null>(null);
  const [answers, setAnswers] = useState<Record<number, Async<string>>>({});
  const [showWhy, setShowWhy] = useState(true);

  // test mode
  const [view, setView] = useState<View>("study");
  const [responses, setResponses] = useState<Record<number, string>>({});
  const [grades, setGrades] = useState<Record<number, Async<Grade>>>({});
  const [startedAt, setStartedAt] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [grading, setGrading] = useState(false);
  const [history, setHistory] = useState<Attempt[]>([]);
  const historyKey = `examradar:attempts:${code}`;

  // Saved progress lives in localStorage, so it can only be read after mount.
  useEffect(() => {
    try { setHistory(JSON.parse(localStorage.getItem(historyKey) ?? "[]")); } catch { /* ignore */ }
    setMastery(loadMastery(code));
  }, [historyKey, code]);

  const progress = useMemo(() => progressSummary(mastery, likely), [mastery, likely]);

  useEffect(() => {
    if (!loading) return;
    const t = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 3500);
    return () => clearInterval(t);
  }, [loading]);

  useEffect(() => {
    if (view !== "test") return;
    const t = setInterval(() => setElapsed(Math.floor((Date.now() - startedAt) / 1000)), 1000);
    return () => clearInterval(t);
  }, [view, startedAt]);

  async function generate(m: PaperMode = mode, focus?: string[]) {
    setLoading(true); setStep(0); setError(null); setNotice(null);
    setAnswers({}); setResponses({}); setGrades({}); setView("study");
    document.getElementById("practice")?.scrollIntoView({ behavior: "smooth" });
    try {
      const data = await postJSON<{ questions: GeneratedQuestion[]; notice?: string }>("/api/generate-paper", { code, mode: m, custom, focus });
      setQuestions(data.questions);
      setPaperMode(m);
      setNotice(data.notice ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  async function toggleAnswer(i: number, q: GeneratedQuestion) {
    if (answers[i] && answers[i].status !== "error") { setAnswers(({ [i]: _, ...rest }) => rest); return; }
    setAnswers((a) => ({ ...a, [i]: { status: "loading" } }));
    try {
      const { answer } = await postJSON<{ answer: string }>("/api/answer", { code, name, question: q.text, marks: q.marks });
      setAnswers((a) => ({ ...a, [i]: { status: "done", value: answer } }));
    } catch (e) {
      setAnswers((a) => ({ ...a, [i]: { status: "error", error: e instanceof Error ? e.message : "Failed" } }));
    }
  }

  function startTest() {
    setResponses({}); setGrades({}); setStartedAt(Date.now()); setElapsed(0); setView("test");
    document.getElementById("paper")?.scrollIntoView({ behavior: "smooth" });
  }

  async function submitTest() {
    if (!questions) return;
    const answered = questions.map((q, i) => ({ q, i })).filter(({ i }) => responses[i]?.trim());
    if (!answered.length) { setError("Write at least one answer before submitting."); return; }
    setError(null); setGrading(true); setView("results");
    setGrades(Object.fromEntries(answered.map(({ i }) => [i, { status: "loading" } as const])));
    const done: Record<number, Grade> = {};
    await pool(answered, 6, async ({ q, i }) => {
      const g = await gradeOne(q, i);
      if (g) done[i] = g;
    });
    setGrading(false);
    const r = summarise(questions, done);
    if (!r.slots.length) return;
    const attempt = { at: Date.now(), score: r.score, outOf: r.outOf, minutes: Math.round(elapsed / 60) };
    const next = [attempt, ...history].slice(0, 10);
    setHistory(next);
    localStorage.setItem(historyKey, JSON.stringify(next));
    setMastery(recordResults(code, r.slots));
  }

  async function gradeOne(q: GeneratedQuestion, i: number): Promise<Grade | null> {
    setGrades((s) => ({ ...s, [i]: { status: "loading" } }));
    try {
      const g = await postJSON<Grade>("/api/grade", { subject: name, question: q.text, marks: q.marks, answer: responses[i] });
      setGrades((s) => ({ ...s, [i]: { status: "done", value: g } }));
      return g;
    } catch (e) {
      setGrades((s) => ({ ...s, [i]: { status: "error", error: e instanceof Error ? e.message : "Failed" } }));
      return null;
    }
  }

  /** Re-mark one answer that failed (e.g. the AI timed out) and update saved progress. */
  async function retryGrade(q: GeneratedQuestion, i: number) {
    const g = await gradeOne(q, i);
    if (g) setMastery(recordResults(code, [{ topic: q.topic, unitId: q.unit_id, score: g.score, marks: q.marks }]));
  }

  const drill = (topics: string[]) => generate("drill", topics);

  const result = useMemo(() => {
    if (!questions || view !== "results") return null;
    const done = Object.fromEntries(Object.entries(grades).flatMap(([i, g]) => (g.status === "done" ? [[i, g.value]] : [])));
    return summarise(questions, done);
  }, [questions, grades, view]);

  const total = questions?.filter((q) => !q.is_or).reduce((s, q) => s + q.marks, 0) ?? 0;
  const suggested = drillTopics(mastery, likely);
  const answeredCount = Object.values(responses).filter((r) => r.trim()).length;

  return (
    <div>
      <div className="rounded-xl border border-line bg-card p-5 print:hidden">
        <h2 className="text-lg font-semibold">Practice paper &amp; self-test</h2>
        <p className="text-sm text-muted mt-1">
          Generate a fresh 70-mark paper in GTU format from the predicted topics. Study it with model answers, or take it as a timed test and get AI marking.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-lg border border-line p-1 bg-paper">
            {([["likely", "Most likely topics"], ["coverage", "Cover every unit"]] as const).map(([m, l]) => (
              <button key={m} onClick={() => setMode(m)} className={`text-sm rounded-md px-3 py-1.5 ${mode === m ? "bg-card shadow-sm font-medium" : "text-muted"}`}>{l}</button>
            ))}
          </div>
          <button onClick={() => generate()} disabled={loading || grading} className="rounded-lg bg-accent text-white px-5 py-2.5 font-medium hover:opacity-90 disabled:opacity-60">
            {loading ? "Generating…" : questions ? "Generate another paper" : "Generate paper"}
          </button>
          {questions && view === "study" && (
            <>
              <button onClick={startTest} className="rounded-lg border-2 border-accent text-accent px-4 py-2 text-sm font-semibold hover:bg-accent-soft">✍️ Take this as a test</button>
              <button onClick={() => window.print()} className="rounded-lg border border-line px-4 py-2.5 text-sm hover:border-ink/30">Print / save PDF</button>
              <label className="text-sm text-muted flex items-center gap-2">
                <input type="checkbox" checked={showWhy} onChange={(e) => setShowWhy(e.target.checked)} /> Show why each question was picked
              </label>
            </>
          )}
        </div>
        {loading && (
          <div className="mt-4 flex items-center gap-3 text-sm text-muted" role="status">
            <span className="h-4 w-4 rounded-full border-2 border-accent border-t-transparent animate-spin" />
            {STEPS[step]} <span className="text-xs">(about 15–40 s)</span>
          </div>
        )}
        {error && (
          <p className="mt-4 text-sm text-red-700" role="alert">
            {error}{" "}
            {!questions && !loading && <button onClick={() => generate(paperMode === "drill" ? "likely" : paperMode)} className="underline font-medium">Try again</button>}
          </p>
        )}
        {notice && <p className="mt-4 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-sm text-amber-900">{notice}</p>}

        <ProgressPanel
          progress={progress}
          mastery={mastery}
          likely={likely}
          unitNames={unitNames}
          history={history}
          busy={loading || grading}
          onDrill={() => drill(suggested)}
          suggested={suggested}
          onReset={() => { if (confirm("Clear your saved test results for this subject?")) { clearMastery(code); localStorage.removeItem(historyKey); setMastery({}); setHistory([]); } }}
        />
      </div>

      {/* sticky test bar */}
      {view === "test" && (
        <div className="sticky top-14 z-10 mt-4 rounded-xl border border-accent/30 bg-accent-soft/90 backdrop-blur px-5 py-3 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="text-sm">
            <span className="font-semibold">Test in progress</span> · ⏱ <span className="tabular-nums">{fmtTime(elapsed)}</span> / 2:30:00 ·{" "}
            {answeredCount} answered · For OR pairs, answer one (if you answer both, the better one counts)
          </div>
          <div className="flex gap-2">
            <button onClick={() => setView("study")} className="rounded-lg border border-line bg-card px-3 py-2 text-sm">Cancel</button>
            <button onClick={submitTest} className="rounded-lg bg-accent text-white px-4 py-2 text-sm font-semibold">Submit for marking</button>
          </div>
        </div>
      )}

      {/* results summary */}
      {view === "results" && result && (
        <div className="mt-6 rounded-xl border border-line bg-card p-6 print:hidden">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div>
              <p className="text-sm text-muted">{grading ? "Marking your answers…" : "Your score"}</p>
              <p className="text-5xl font-semibold tabular-nums mt-1">
                {result.score}<span className="text-2xl text-muted">/{result.outOf}</span>
              </p>
              <p className="text-sm text-muted mt-1">
                {result.outOf < total && `You attempted ${result.outOf} of ${total} marks. `}
                {result.outOf ? `${Math.round((100 * result.score) / result.outOf)}% on what you attempted` : ""} · time {fmtTime(elapsed)}
              </p>
              {grading && <p className="text-xs text-accent mt-2">{Object.values(grades).filter((g) => g.status !== "loading").length}/{Object.keys(grades).length} answers marked</p>}
            </div>
            <div className="flex-1 min-w-64 max-w-md">
              <p className="text-sm font-medium mb-2">By unit</p>
              <ul className="space-y-1.5">
                {result.units.map((u) => (
                  <li key={u.unitId} className="text-xs">
                    <div className="flex justify-between"><span>{u.unitId} {unitNames[u.unitId] ?? ""}</span><span className="tabular-nums">{u.score}/{u.outOf}</span></div>
                    <div className="h-1.5 rounded-full bg-line mt-0.5 overflow-hidden">
                      <div className={`h-full rounded-full ${u.score / u.outOf >= 0.6 ? "bg-emerald-500" : u.score / u.outOf >= 0.4 ? "bg-amber-500" : "bg-red-500"}`} style={{ width: `${(100 * u.score) / (u.outOf || 1)}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          {!grading && result.weak.length > 0 && (
            <div className="mt-5 rounded-lg bg-red-50 border border-red-100 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-red-800">Revise these topics first</p>
                <p className="text-sm text-red-900 mt-1">{result.weak.join(" · ")}</p>
              </div>
              <button onClick={() => drill(result.weak.slice(0, 3))} className="rounded-lg bg-red-700 text-white px-4 py-2 text-sm font-semibold hover:opacity-90">
                Drill {Math.min(3, result.weak.length) === 1 ? "this topic" : `these ${Math.min(3, result.weak.length)} topics`} →
              </button>
            </div>
          )}
          {!grading && Object.values(grades).some((g) => g.status === "error") && (
            <p className="mt-3 text-sm text-amber-800">Some answers couldn&apos;t be marked. Use “Retry marking” under them; the score updates as they come in.</p>
          )}
          <div className="mt-5 flex gap-2">
            <button onClick={startTest} className="rounded-lg border border-line px-4 py-2 text-sm">Retake this paper</button>
            <button onClick={() => setView("study")} className="rounded-lg border border-line px-4 py-2 text-sm">Back to study mode</button>
          </div>
        </div>
      )}

      {questions && !loading && (
        <article id="paper" className="mt-6 rounded-xl border border-line bg-card p-6 sm:p-10 print:border-0 print:p-0 scroll-mt-32">
          <header className="text-center border-b border-line pb-4 mb-6">
            <p className="text-xs uppercase tracking-widest text-muted">
              {paperMode === "drill" ? "ExamRadar weak-topic drill" : "ExamRadar practice paper · not an official GTU paper"}
            </p>
            <h3 className="text-xl font-semibold mt-1">{name}</h3>
            <p className="text-sm text-muted mt-1">
              {code && !code.startsWith("custom-") && <>Subject code {code} · </>}Total marks {total} ·{" "}
              {paperMode === "drill" ? `Focus: ${[...new Set(questions.map((q) => q.topic))].join(", ")}` : paperMode === "likely" ? "Most likely topics" : "Full syllabus coverage"}
            </p>
            <p className="text-xs text-muted mt-2">Attempt all questions. Make suitable assumptions wherever necessary. Figures to the right indicate full marks.</p>
          </header>
          <ol className="space-y-1">
            {questions.map((q, i) => {
              const first = i === 0 || questions[i - 1].q !== q.q;
              const orStart = q.is_or && (i === 0 || !questions[i - 1].is_or);
              const ans = answers[i];
              const grade = grades[i];
              return (
                <li key={i} className={first ? "pt-4" : ""}>
                  {orStart && <p className="text-center text-xs font-semibold tracking-widest text-muted py-2">OR</p>}
                  <div className="flex gap-3">
                    <span className="w-10 shrink-0 font-semibold text-sm pt-0.5">{first || orStart ? `Q.${q.q}` : ""}</span>
                    <span className="w-6 shrink-0 text-sm text-muted pt-0.5">({q.part})</span>
                    <div className="flex-1 min-w-0">
                      <p>{q.text}</p>
                      {showWhy && view === "study" && (
                        <p className="text-xs text-muted mt-1 print:hidden">
                          <span className="text-accent font-medium">{q.unit_id}</span> {unitNames[q.unit_id] ?? ""} · {q.topic} · {q.why}
                        </p>
                      )}

                      {view === "test" && (
                        <textarea
                          value={responses[i] ?? ""}
                          onChange={(e) => setResponses((r) => ({ ...r, [i]: e.target.value }))}
                          placeholder={`Write your answer (${q.marks} marks)…`}
                          rows={q.marks >= 7 ? 8 : q.marks >= 4 ? 5 : 3}
                          className="mt-2 mb-3 w-full rounded-lg border border-line bg-paper p-3 text-sm focus:outline-none focus:border-accent"
                        />
                      )}

                      {view === "results" && responses[i]?.trim() && (
                        <div className="mt-2 mb-2 rounded-lg border border-line p-3 text-sm">
                          <p className="text-xs font-medium text-muted mb-1">Your answer</p>
                          <p className="whitespace-pre-wrap text-ink/80">{responses[i]}</p>
                          {grade?.status === "loading" && <p className="text-xs text-accent mt-2">Marking…</p>}
                          {grade?.status === "error" && (
                            <p className="text-xs text-red-700 mt-2">
                              {grade.error}{" "}
                              {!grading && <button onClick={() => retryGrade(q, i)} className="underline font-medium">Retry marking</button>}
                            </p>
                          )}
                          {grade?.status === "done" && (
                            <div className="mt-3 border-t border-line pt-3">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold tabular-nums">{grade.value.score}/{q.marks}</span>
                                <span className={`text-[11px] border rounded-full px-2 py-0.5 ${VERDICT_STYLE[grade.value.verdict]}`}>{grade.value.verdict}</span>
                              </div>
                              <ul className="mt-2 space-y-0.5 text-xs">
                                {grade.value.covered.map((c) => <li key={c} className="text-emerald-800">✓ {c}</li>)}
                                {grade.value.missing.map((m) => <li key={m} className="text-red-700">✗ {m}</li>)}
                              </ul>
                              <p className="text-xs text-muted mt-2"><span className="font-medium text-ink">Tip:</span> {grade.value.tip}</p>
                            </div>
                          )}
                        </div>
                      )}

                      {view !== "test" && (
                        <button onClick={() => toggleAnswer(i, q)} className="mt-1.5 mb-2 text-xs text-accent hover:underline print:hidden">
                          {ans?.status === "loading" ? "Writing model answer…" : ans && ans.status !== "error" ? "Hide model answer" : "Show model answer"}
                        </button>
                      )}
                      {ans?.status === "done" && view !== "test" && (
                        <div className="prose-answer rounded-lg bg-accent-soft/50 border border-accent/15 p-4 mb-3">
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>{ans.value}</ReactMarkdown>
                        </div>
                      )}
                      {ans?.status === "error" && <p className="text-xs text-red-700 mb-2">{ans.error} Click “Show model answer” to retry.</p>}
                    </div>
                    <span className="w-8 shrink-0 text-right text-sm tabular-nums pt-0.5">{q.marks}</span>
                  </div>
                </li>
              );
            })}
          </ol>
          {view === "test" && (
            <div className="mt-8 flex justify-end">
              <button onClick={submitTest} className="rounded-lg bg-accent text-white px-6 py-3 font-semibold">Submit for marking</button>
            </div>
          )}
        </article>
      )}
    </div>
  );
}

/** Total score where each (question, part) slot counts once: for OR pairs the better attempt counts. */
function summarise(questions: GeneratedQuestion[], grades: Record<number, Grade>) {
  const best = new Map<string, { score: number; marks: number; unit: string; topic: string }>();
  questions.forEach((q, i) => {
    const g = grades[i];
    if (!g) return;
    const prev = best.get(slotKey(q));
    if (!prev || g.score > prev.score) best.set(slotKey(q), { score: g.score, marks: q.marks, unit: q.unit_id, topic: q.topic });
  });
  const slots = [...best.values()];
  const units = new Map<string, { score: number; outOf: number }>();
  for (const s of slots) {
    const u = units.get(s.unit) ?? { score: 0, outOf: 0 };
    u.score += s.score; u.outOf += s.marks;
    units.set(s.unit, u);
  }
  return {
    slots: slots.map((s) => ({ topic: s.topic, unitId: s.unit, score: s.score, marks: s.marks })),
    score: slots.reduce((a, s) => a + s.score, 0),
    outOf: slots.reduce((a, s) => a + s.marks, 0),
    units: [...units.entries()].map(([unitId, v]) => ({ unitId, ...v })).sort((a, b) => a.unitId.localeCompare(b.unitId)),
    weak: [...new Set(slots.filter((s) => s.score / s.marks < 0.5).map((s) => s.topic))],
  };
}

const pctText = (x: number) => `${Math.round(x * 100)}%`;
const barColor = (x: number) => (x >= 0.6 ? "bg-emerald-500" : x >= 0.4 ? "bg-amber-500" : "bg-red-500");

/** Readiness, weak topics and a one-click drill, built from every test taken on this subject. */
function ProgressPanel({ progress, mastery, likely, unitNames, history, busy, suggested, onDrill, onReset }: {
  progress: ReturnType<typeof progressSummary>;
  mastery: Mastery;
  likely: LikelyTopic[];
  unitNames: Record<string, string>;
  history: Attempt[];
  busy: boolean;
  suggested: string[];
  onDrill: () => void;
  onReset: () => void;
}) {
  if (!Object.keys(mastery).length) {
    return (
      <p className="mt-4 text-xs text-muted">
        Take a test and ExamRadar will track how ready you are for the likely topics, find your weak ones and drill you on them.
      </p>
    );
  }
  const unitOf = new Map(likely.map((t) => [t.topic, t.unitId]));
  return (
    <div className="mt-5 grid gap-5 md:grid-cols-3 rounded-lg border border-line bg-paper p-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-muted">Exam readiness</p>
        <p className="text-3xl font-semibold tabular-nums mt-1">{pctText(progress.readiness)}</p>
        <div className="h-1.5 rounded-full bg-line mt-1 overflow-hidden">
          <div className={`h-full rounded-full ${barColor(progress.readiness)}`} style={{ width: pctText(progress.readiness) }} />
        </div>
        <p className="text-xs text-muted mt-2">
          Your marks on the {progress.topCount} most likely topics, weighted by likelihood. You have tested {progress.tested} of them.
        </p>
        {history.length > 0 && (
          <p className="text-xs text-muted mt-2">Recent tests: {history.slice(0, 4).map((h) => `${h.score}/${h.outOf}`).join(" · ")}</p>
        )}
      </div>

      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-muted">Weak topics</p>
        {progress.weak.length ? (
          <ul className="mt-2 space-y-1.5">
            {progress.weak.slice(0, 5).map((w) => (
              <li key={w.topic} className="text-xs">
                <div className="flex justify-between gap-2">
                  <span className="truncate" title={`${w.unitId} ${unitNames[w.unitId] ?? ""}`}>{w.topic}</span>
                  <span className="tabular-nums shrink-0">{pctText(w.mastery)}</span>
                </div>
                <div className="h-1 rounded-full bg-line mt-0.5 overflow-hidden">
                  <div className={`h-full rounded-full ${barColor(w.mastery)}`} style={{ width: pctText(Math.max(w.mastery, 0.03)) }} />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm mt-2 text-emerald-800">No weak topics so far. 🎉</p>
        )}
      </div>

      <div className="flex flex-col">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted">Next step</p>
        {suggested.length ? (
          <>
            <p className="text-xs text-muted mt-2">A {suggested.length * 2}-question drill on:</p>
            <ul className="mt-1 space-y-0.5 text-xs">
              {suggested.map((t) => (
                <li key={t}>
                  <span className="text-accent font-medium">{unitOf.get(t)}</span> {t}
                  {masteryOf(mastery, t) === null && <span className="text-muted"> (not tested yet)</span>}
                </li>
              ))}
            </ul>
            <button onClick={onDrill} disabled={busy} className="mt-3 rounded-lg bg-accent text-white px-4 py-2 text-sm font-semibold hover:opacity-90 disabled:opacity-60 self-start">
              🎯 Drill my weak topics
            </button>
          </>
        ) : (
          <p className="text-xs text-muted mt-2">You have covered every likely topic. Take a full paper to keep sharp.</p>
        )}
        <button onClick={onReset} className="mt-auto pt-3 text-[11px] text-muted hover:text-red-700 self-start">Reset my progress</button>
      </div>
    </div>
  );
}
