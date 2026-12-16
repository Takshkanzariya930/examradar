import { chat } from "@/lib/adaption";
import { getPapers, getSubject } from "@/lib/data";
import { limit } from "@/lib/guard";
import { topicStats } from "@/lib/scoring";
import { cleanCustom } from "@/lib/validate";
import fallbackJson from "@/data/fallback-papers.json";

/** One ready-made paper per built-in subject and mode, served if the AI service is down. */
const FALLBACK = fallbackJson as Record<string, Partial<Record<"likely" | "coverage", GeneratedQuestion[]>>>;

export const maxDuration = 120;

export interface GeneratedQuestion {
  q: number;
  part: string;
  is_or: boolean;
  text: string;
  marks: number;
  unit_id: string;
  topic: string;
  why: string;
}

const SCHEMA = {
  name: "practice_paper",
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["questions"],
    properties: {
      questions: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["q", "part", "is_or", "text", "marks", "unit_id", "topic", "why"],
          properties: {
            q: { type: "integer" },
            part: { type: "string", enum: ["a", "b", "c"] },
            is_or: { type: "boolean" },
            text: { type: "string" },
            marks: { type: "integer", enum: [3, 4, 7] },
            unit_id: { type: "string" },
            topic: { type: "string" },
            why: { type: "string", description: "One short line: why this topic is likely (cite the stats)" },
          },
        },
      },
    },
  },
};

const FORMAT = `GTU 70-mark format, exactly 25 items in this order:
Q1: a(3) b(4) c(7)
Q2: a(3) b(4) c(7), then OR c(7)
Q3: a(3) b(4) c(7), then OR a(3) b(4) c(7)
Q4: a(3) b(4) c(7), then OR a(3) b(4) c(7)
Q5: a(3) b(4) c(7), then OR a(3) b(4) c(7)
OR items have is_or=true and the same q number. An OR item should test a different topic than the item it replaces.`;

const DRILL_FORMAT = (n: number) => `Weak-topic drill, exactly ${n * 2} items: for EACH focus topic, one 4-mark item followed by one 7-mark item.
Number them q=1..${n * 2}, part "a", is_or false. Never use other topics.`;

type Mode = "likely" | "coverage" | "drill";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { code?: string; mode?: Mode; custom?: unknown; focus?: unknown } | null;
  if (!body) return Response.json({ error: "Bad request" }, { status: 400 });
  const mode: Mode = body.mode === "coverage" || body.mode === "drill" ? body.mode : "likely";
  // student-added subjects are sent from the browser
  const custom = body.custom ? cleanCustom(body.custom) : null;
  if (body.custom && !custom) return Response.json({ error: "That subject is too large or not valid." }, { status: 400 });
  const code = String(body.code ?? "");
  const subject = custom?.subject ?? getSubject(code);
  const papers = custom?.papers ?? getPapers(code);
  if (!subject?.units?.length || !papers.length) return Response.json({ error: "Unknown subject" }, { status: 404 });

  const stats = topicStats(subject, papers);
  const focus = mode === "drill" && Array.isArray(body.focus)
    ? [...new Set(body.focus.map(String))].filter((t) => stats.some((s) => s.topic === t)).slice(0, 4)
    : [];
  if (mode === "drill" && !focus.length) return Response.json({ error: "Pick at least one topic to drill." }, { status: 400 });

  const limited = await limit(req, "generate-paper");
  if (limited) return limited;

  const pool =
    mode === "coverage" ? subject.units.flatMap((u) => stats.filter((s) => s.unitId === u.id).slice(0, 3))
    : mode === "drill" ? stats.filter((s) => focus.includes(s.topic))
    : stats.slice(0, 18);

  const context = pool
    .map((s) => {
      const examples = s.questions.slice(0, 2).map((q) => `    e.g. [${q.paper}, ${q.marks}m] ${q.text}`).join("\n");
      return `- ${s.unitId} | ${s.topic} | likelihood ${s.score}/100 | ${s.reason}\n${examples}`;
    })
    .join("\n");

  const system = `You are an experienced Gujarat Technological University (GTU) paper setter for "${subject.name}"${subject.code ? ` (${subject.code})` : ""}.
${mode === "drill"
  ? `Write a short practice drill on the student's WEAK topics so they can fix them. Rules:
- Start with a question that checks the basics, then a deeper exam-style one.`
  : `Write a NEW practice paper that predicts the coming exam. Rules:
- Favour topics with higher likelihood; ${mode === "coverage" ? "cover every unit at least once" : "most marks should come from the top topics"}.`}
- Write fresh questions in authentic GTU wording and difficulty. You may lightly rephrase a frequently repeated past question, but never copy many verbatim.
- 3-mark = define/list/short; 4-mark = differentiate/short explain/small numerical; 7-mark = explain in detail/algorithm/program/numerical.
${mode === "drill" ? "" : "- Variety: use at most 2 items from the same topic, and within one main question (Q.n) use different topics for a, b and c.\n"}- topic and unit_id must be copied from the topic list below.
${mode === "drill" ? DRILL_FORMAT(focus.length) : FORMAT}

Topic statistics from ${stats[0]?.totalPapers ?? 0} past papers:
${context}`;

  try {
    const content = await chat({
      messages: [{ role: "system", content: system }, { role: "user", content: "Generate the practice paper." }],
      schema: SCHEMA,
      maxTokens: 12000,
      temperature: 0.7,
      timeoutMs: 55_000,
    });
    const { questions } = JSON.parse(content) as { questions: GeneratedQuestion[] };
    if (!questions?.length) throw new Error("empty paper");
    return Response.json({ subject: { code: subject.code, name: subject.name }, mode, questions });
  } catch (e) {
    console.error("generate-paper failed", e);
    const saved = !custom && mode !== "drill" ? FALLBACK[code]?.[mode] : undefined;
    if (saved) {
      return Response.json({
        subject: { code: subject.code, name: subject.name }, mode, questions: saved,
        notice: "The AI service is busy, so this is a ready-made paper from the same predictions. Try again in a minute for a fresh one.",
      });
    }
    return Response.json({ error: "The AI model is busy. Please try again." }, { status: 502 });
  }
}
