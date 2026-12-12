"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { loadCustom } from "@/lib/customStore";
import type { CustomSubject } from "@/lib/types";

/** Student-added subject cards plus the "add your own" card, for the landing grid. */
export default function YourSubjects() {
  const [subjects, setSubjects] = useState<CustomSubject[]>([]);
  // Saved subjects live in localStorage, so they can only be read after mount.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setSubjects(loadCustom()), []);

  return (
    <>
      {subjects.map((s) => (
        <Link key={s.id} href={`/my?id=${s.id}`} className="group rounded-xl border border-line bg-card p-5 hover:border-accent/50 hover:shadow-sm transition">
          <div className="flex items-baseline justify-between">
            <span className="text-xs font-medium text-accent">Your subject</span>
            <span className="text-xs text-muted">{s.papers.length} papers</span>
          </div>
          <h3 className="mt-2 text-lg font-semibold group-hover:text-accent">{s.subject.name}</h3>
          <p className="text-xs text-muted mt-0.5">{s.subject.units.length} units · saved in this browser</p>
        </Link>
      ))}
      <Link href="/add" className="rounded-xl border-2 border-dashed border-line p-5 flex flex-col items-center justify-center text-center hover:border-accent/50 hover:bg-card transition min-h-44">
        <span className="text-3xl text-accent leading-none">+</span>
        <span className="mt-2 font-semibold">Add your own subject</span>
        <span className="text-xs text-muted mt-1 max-w-56">Upload past papers for any subject and get the same predictions, heatmap and tests</span>
      </Link>
    </>
  );
}
