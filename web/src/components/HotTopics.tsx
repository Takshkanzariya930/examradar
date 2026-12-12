"use client";

import { useState } from "react";
import type { TopicStat } from "@/lib/scoring";

const LABEL_STYLE: Record<TopicStat["label"], string> = {
  "Very likely": "bg-red-50 text-red-700 border-red-200",
  Likely: "bg-amber-50 text-amber-800 border-amber-200",
  Possible: "bg-sky-50 text-sky-800 border-sky-200",
  Rare: "bg-stone-50 text-stone-600 border-stone-200",
};

export default function HotTopics({ stats, unitNames }: { stats: TopicStat[]; unitNames: Record<string, string> }) {
  const [open, setOpen] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [unit, setUnit] = useState("all");

  const filtered = stats.filter((s) => unit === "all" || s.unitId === unit);
  const shown = showAll ? filtered : filtered.slice(0, 10);

  return (
    <div>
      <div className="flex flex-wrap gap-1.5 mb-3">
        {["all", ...Object.keys(unitNames)].map((u) => (
          <button
            key={u}
            onClick={() => setUnit(u)}
            title={u === "all" ? "All units" : unitNames[u]}
            className={`text-xs rounded-full border px-2.5 py-1 ${unit === u ? "bg-ink text-white border-ink" : "border-line bg-card hover:border-ink/30"}`}
          >
            {u === "all" ? "All units" : u}
          </button>
        ))}
      </div>
      <ol className="rounded-xl border border-line bg-card divide-y divide-line">
        {shown.map((s, i) => {
          const isOpen = open === s.topic;
          return (
            <li key={s.topic}>
              <button onClick={() => setOpen(isOpen ? null : s.topic)} className="w-full text-left px-4 py-3 hover:bg-paper/60" aria-expanded={isOpen}>
                <div className="flex items-center gap-3">
                  <span className="w-5 text-xs text-muted tabular-nums">{i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium">{s.topic}</span>
                      <span className={`text-[11px] border rounded-full px-2 py-0.5 ${LABEL_STYLE[s.label]}`}>{s.label}</span>
                    </div>
                    <p className="text-xs text-muted mt-0.5 truncate">
                      {s.unitId} {unitNames[s.unitId]} · {s.reason}
                    </p>
                  </div>
                  <div className="w-24 shrink-0">
                    <div className="flex justify-end text-sm font-semibold tabular-nums">{s.score}</div>
                    <div className="h-1.5 rounded-full bg-line mt-1 overflow-hidden">
                      <div className="h-full rounded-full bg-accent" style={{ width: `${s.score}%` }} />
                    </div>
                  </div>
                </div>
              </button>
              {isOpen && (
                <div className="px-4 pb-4 pl-12">
                  {s.questions.length ? (
                    <ul className="space-y-1.5">
                      {s.questions.map((q, j) => (
                        <li key={j} className="text-sm flex gap-3">
                          <span className="font-mono text-xs text-muted w-12 shrink-0 pt-0.5">{q.paper}</span>
                          <span className="flex-1">{q.text}</span>
                          <span className="text-xs text-muted shrink-0">{q.marks}m</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted">Never asked in the papers we have, so it is low risk but still on the syllabus.</p>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {filtered.length > 10 && (
        <button onClick={() => setShowAll(!showAll)} className="mt-3 text-sm text-accent hover:underline">
          {showAll ? "Show top 10" : `Show all ${filtered.length} topics`}
        </button>
      )}
    </div>
  );
}
