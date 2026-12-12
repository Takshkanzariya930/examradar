"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { newCustomId, saveCustom } from "@/lib/customStore";
import type { Paper, Subject } from "@/lib/types";

type FileState = { name: string; status: "waiting" | "reading" | "done" | "error"; info?: string };
interface Extracted { file: string; subject_name: string; subject_code: string; session: "Summer" | "Winter"; year: number; questions: Paper["questions"] }

export default function AddSubjectPage() {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [syllabus, setSyllabus] = useState("");
  const [states, setStates] = useState<FileState[]>([]);
  const [phase, setPhase] = useState<"idle" | "reading" | "mapping">("idle");
  const [error, setError] = useState<string | null>(null);

  function pick(list: FileList | null) {
    const pdfs = [...(list ?? [])].filter((f) => f.name.toLowerCase().endsWith(".pdf")).slice(0, 15);
    setFiles(pdfs);
    setStates(pdfs.map((f) => ({ name: f.name, status: "waiting" })));
    setError(pdfs.length ? null : "Choose PDF files of past papers.");
  }

  async function run() {
    setError(null);
    setPhase("reading");
    const extracted: Extracted[] = [];
    const update = (i: number, s: Partial<FileState>) => setStates((prev) => prev.map((x, j) => (j === i ? { ...x, ...s } : x)));

    // read papers, 4 at a time
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(4, files.length) }, async () => {
      while (next < files.length) {
        const i = next++;
        update(i, { status: "reading" });
        try {
          const fd = new FormData();
          fd.append("file", files[i]);
          const res = await fetch("/api/extract-paper", { method: "POST", body: fd });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error);
          extracted.push(data);
          update(i, { status: "done", info: `${data.session} ${data.year} · ${data.questions.length} questions` });
        } catch (e) {
          update(i, { status: "error", info: e instanceof Error ? e.message : "Failed" });
        }
      }
    }));

    if (!extracted.length) { setPhase("idle"); setError("None of the papers could be read."); return; }

    // keep one paper per exam session
    const seen = new Set<string>();
    const unique = extracted.filter((p) => { const k = `${p.session}${p.year}`; if (seen.has(k)) return false; seen.add(k); return true; });
    const subjectName = name.trim() || extracted[0].subject_name || "My subject";
    const subjectCode = code.trim() || extracted[0].subject_code || "";
    setName(subjectName);

    setPhase("mapping");
    try {
      const res = await fetch("/api/build-subject", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: subjectName, code: subjectCode, syllabus, papers: unique }),
      });
      const data = (await res.json()) as { subject: Subject; papers: Paper[]; error?: string };
      if (!res.ok) throw new Error(data.error);
      const id = newCustomId();
      saveCustom({ id, subject: { ...data.subject, code: data.subject.code || id }, papers: data.papers, createdAt: Date.now() });
      router.push(`/my?id=${id}`);
    } catch (e) {
      setPhase("idle");
      setError(e instanceof Error ? e.message : "Something went wrong");
    }
  }

  const busy = phase !== "idle";

  return (
    <div className="mx-auto max-w-3xl px-5 py-12">
      <Link href="/" className="text-sm text-muted hover:text-ink">← Home</Link>
      <h1 className="text-3xl font-semibold tracking-tight mt-3">Add your own subject</h1>
      <p className="text-muted mt-2">
        Upload past papers for any subject. ExamRadar reads every question, builds the unit and topic map, and gives you the same hot-topic
        predictions, heatmap, practice papers and self-tests. Your subject is saved only in this browser.
      </p>

      <div className="mt-8 space-y-5 rounded-xl border border-line bg-card p-6">
        <div>
          <label className="text-sm font-medium">1. Past papers (PDF, up to 15)</label>
          <label className={`mt-2 flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-line bg-paper px-4 py-8 text-center ${busy ? "opacity-60" : "cursor-pointer hover:border-accent/50"}`}>
            <input type="file" accept="application/pdf,.pdf" multiple disabled={busy} className="sr-only" onChange={(e) => pick(e.target.files)} />
            <span className="text-sm font-medium">{files.length ? `${files.length} PDF${files.length > 1 ? "s" : ""} selected` : "Click to choose PDFs"}</span>
            <span className="text-xs text-muted mt-1">Text PDFs work best. More papers mean better predictions (5 or more recommended).</span>
          </label>
          {states.length > 0 && (
            <ul className="mt-3 space-y-1 text-sm">
              {states.map((s) => (
                <li key={s.name} className="flex items-center gap-2">
                  <span className="w-4 text-center">
                    {s.status === "done" ? "✓" : s.status === "error" ? "✗" : s.status === "reading" ? <span className="inline-block h-3 w-3 rounded-full border-2 border-accent border-t-transparent animate-spin" /> : "·"}
                  </span>
                  <span className="truncate">{s.name}</span>
                  {s.info && <span className={`text-xs ${s.status === "error" ? "text-red-700" : "text-muted"}`}>{s.info}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="text-sm font-medium">2. Subject name <span className="text-muted font-normal">(optional, read from the paper)</span></label>
            <input value={name} onChange={(e) => setName(e.target.value)} disabled={busy} placeholder="e.g. Operating Systems" className="mt-1 w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="text-sm font-medium">Code <span className="text-muted font-normal">(optional)</span></label>
            <input value={code} onChange={(e) => setCode(e.target.value)} disabled={busy} placeholder="e.g. 3140702" className="mt-1 w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm" />
          </div>
        </div>

        <div>
          <label className="text-sm font-medium">3. Syllabus <span className="text-muted font-normal">(optional: paste units and topics for more accurate mapping)</span></label>
          <textarea value={syllabus} onChange={(e) => setSyllabus(e.target.value)} disabled={busy} rows={5} placeholder={"Unit 1: Introduction - ...\nUnit 2: Process management - ..."} className="mt-1 w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm" />
        </div>

        <button onClick={run} disabled={busy || !files.length} className="w-full rounded-lg bg-accent text-white px-5 py-3 font-medium hover:opacity-90 disabled:opacity-50">
          {phase === "reading" ? "Reading papers…" : phase === "mapping" ? "Building syllabus map and tagging questions… (up to a minute)" : "Analyse papers"}
        </button>
        {error && <p className="text-sm text-red-700">{error}</p>}
      </div>
    </div>
  );
}
