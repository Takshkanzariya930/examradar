"use client";

import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { GeneratedQuestion } from "@/app/api/generate-paper/route";

type Mode = "likely" | "coverage";
type AnswerState = { status: "loading" } | { status: "done"; text: string } | { status: "error"; text: string };

const STEPS = ["Ranking topics by likelihood…", "Picking past questions as style examples…", "Writing questions in GTU format…", "Balancing marks across units…"];

export default function PaperGenerator({ code, name, unitNames }: { code: string; name: string; unitNames: Record<string, string> }) {
  const [mode, setMode] = useState<Mode>("likely");
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [questions, setQuestions] = useState<GeneratedQuestion[] | null>(null);
  const [answers, setAnswers] = useState<Record<number, AnswerState>>({});
  const [showWhy, setShowWhy] = useState(true);

  useEffect(() => {
    if (!loading) return;
    const t = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 3500);
    return () => clearInterval(t);
  }, [loading]);

  async function generate() {
    setLoading(true);
    setStep(0);
    setError(null);
    setAnswers({});
    try {
      const res = await fetch("/api/generate-paper", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, mode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong");
      setQuestions(data.questions);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  async function toggleAnswer(i: number, q: GeneratedQuestion) {
    if (answers[i]?.status === "done" || answers[i]?.status === "loading") {
      setAnswers(({ [i]: _, ...rest }) => rest);
      return;
    }
    setAnswers((a) => ({ ...a, [i]: { status: "loading" } }));
    try {
      const res = await fetch("/api/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, question: q.text, marks: q.marks }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setAnswers((a) => ({ ...a, [i]: { status: "done", text: data.answer } }));
    } catch (e) {
      setAnswers((a) => ({ ...a, [i]: { status: "error", text: e instanceof Error ? e.message : "Failed" } }));
    }
  }

  const total = questions?.filter((q) => !q.is_or).reduce((s, q) => s + q.marks, 0) ?? 0;

  return (
    <div>
      <div className="rounded-xl border border-line bg-card p-5 print:hidden">
        <h2 className="text-lg font-semibold">Practice paper generator</h2>
        <p className="text-sm text-muted mt-1">A fresh 70-mark paper in GTU format, built from the predicted topics. Every question has a model answer.</p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-lg border border-line p-1 bg-paper">
            {([["likely", "Most likely topics"], ["coverage", "Cover every unit"]] as const).map(([m, l]) => (
              <button key={m} onClick={() => setMode(m)} className={`text-sm rounded-md px-3 py-1.5 ${mode === m ? "bg-card shadow-sm font-medium" : "text-muted"}`}>
                {l}
              </button>
            ))}
          </div>
          <button onClick={generate} disabled={loading} className="rounded-lg bg-accent text-white px-5 py-2.5 font-medium hover:opacity-90 disabled:opacity-60">
            {loading ? "Generating…" : questions ? "Generate another" : "Generate paper"}
          </button>
          {questions && (
            <>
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
            {STEPS[step]} <span className="text-xs">(about 20–40 s)</span>
          </div>
        )}
        {error && <p className="mt-4 text-sm text-red-700">{error}</p>}
      </div>

      {questions && !loading && (
        <article className="mt-6 rounded-xl border border-line bg-card p-6 sm:p-10 print:border-0 print:p-0">
          <header className="text-center border-b border-line pb-4 mb-6">
            <p className="text-xs uppercase tracking-widest text-muted">ExamRadar practice paper · not an official GTU paper</p>
            <h3 className="text-xl font-semibold mt-1">{name}</h3>
            <p className="text-sm text-muted mt-1">
              Subject code {code} · Total marks {total} · {mode === "likely" ? "Most likely topics" : "Full syllabus coverage"}
            </p>
            <p className="text-xs text-muted mt-2">Attempt all questions. Make suitable assumptions wherever necessary. Figures to the right indicate full marks.</p>
          </header>
          <ol className="space-y-1">
            {questions.map((q, i) => {
              const first = i === 0 || questions[i - 1].q !== q.q;
              const orStart = q.is_or && (i === 0 || !questions[i - 1].is_or);
              const ans = answers[i];
              return (
                <li key={i} className={first ? "pt-4" : ""}>
                  {orStart && <p className="text-center text-xs font-semibold tracking-widest text-muted py-2">OR</p>}
                  <div className="flex gap-3">
                    <span className="w-10 shrink-0 font-semibold text-sm pt-0.5">{first || orStart ? `Q.${q.q}` : ""}</span>
                    <span className="w-6 shrink-0 text-sm text-muted pt-0.5">({q.part})</span>
                    <div className="flex-1 min-w-0">
                      <p>{q.text}</p>
                      {showWhy && (
                        <p className="text-xs text-muted mt-1 print:hidden">
                          <span className="text-accent font-medium">{q.unit_id}</span> {unitNames[q.unit_id] ?? ""} · {q.topic} · {q.why}
                        </p>
                      )}
                      <button onClick={() => toggleAnswer(i, q)} className="mt-1.5 mb-2 text-xs text-accent hover:underline print:hidden">
                        {ans?.status === "loading" ? "Writing model answer…" : ans?.status === "done" ? "Hide answer" : "Show model answer"}
                      </button>
                      {ans?.status === "done" && (
                        <div className="prose-answer rounded-lg bg-accent-soft/50 border border-accent/15 p-4 mb-3">
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>{ans.text}</ReactMarkdown>
                        </div>
                      )}
                      {ans?.status === "error" && <p className="text-xs text-red-700 mb-2">{ans.text}</p>}
                    </div>
                    <span className="w-8 shrink-0 text-right text-sm tabular-nums pt-0.5">{q.marks}</span>
                  </div>
                </li>
              );
            })}
          </ol>
        </article>
      )}
    </div>
  );
}
