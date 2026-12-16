import { chat } from "@/lib/adaption";
import { limit } from "@/lib/guard";
import type { Paper, QType, Subject } from "@/lib/types";

export const maxDuration = 180;

interface RawQuestion { q: number; part: string; is_or: boolean; text: string; marks: number; type: QType }
interface RawPaper { file: string; session: "Summer" | "Winter"; year: number; questions: RawQuestion[] }

const SCHEMA = {
  name: "subject_map",
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["units", "tags"],
    properties: {
      units: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["id", "name", "topics"],
          properties: {
            id: { type: "string", description: "U1, U2, ..." },
            name: { type: "string" },
            topics: { type: "array", items: { type: "string" } },
          },
        },
      },
      tags: {
        type: "array",
        description: "One entry per question number",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["i", "unit_id", "topic"],
          properties: { i: { type: "integer" }, unit_id: { type: "string" }, topic: { type: "string" } },
        },
      },
    },
  },
};

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { name: string; code?: string; syllabus?: string; papers: RawPaper[] } | null;
  if (!body || typeof body.name !== "string" || !Array.isArray(body.papers)) return Response.json({ error: "Bad request" }, { status: 400 });
  body.name = body.name.slice(0, 120);
  body.code = typeof body.code === "string" ? body.code.slice(0, 40) : "";
  body.syllabus = typeof body.syllabus === "string" ? body.syllabus : "";
  const papers = body.papers.filter((p) => Array.isArray(p?.questions) && p.questions.length);
  if (!body.name.trim() || !papers.length) return Response.json({ error: "Add a subject name and at least one paper" }, { status: 400 });
  if (papers.length > 15) return Response.json({ error: "Upload at most 15 papers" }, { status: 400 });
  if (papers.reduce((n, p) => n + p.questions.length, 0) > 600) return Response.json({ error: "Those papers have too many questions" }, { status: 400 });
  for (const p of papers) for (const q of p.questions) q.text = String(q?.text ?? "").slice(0, 1500);

  const limited = await limit(req, "build-subject");
  if (limited) return limited;

  const flat = papers.flatMap((p) => p.questions.map((q) => ({ p, q })));
  const list = flat.map(({ q }, i) => `${i}. ${q.text.replace(/\s+/g, " ").slice(0, 300)}`).join("\n");
  const syllabus = body.syllabus?.trim();

  const system = `You organise past exam questions for the subject "${body.name}" into a syllabus map.
${syllabus
    ? `Use THIS syllabus (keep its unit order and names; split each unit into 3-8 concise topics):\n${syllabus.slice(0, 8000)}`
    : "No syllabus was given: infer the standard university syllabus for this subject as 4-7 units, each with 3-8 concise topics that the questions actually cover."}
Then tag EVERY numbered question (0 to ${flat.length - 1}) with exactly one unit_id and one topic copied exactly from your units. Return one tag per question.`;

  try {
    const content = await chat({
      messages: [{ role: "system", content: system }, { role: "user", content: list }],
      schema: SCHEMA,
      maxTokens: 24000,
      temperature: 0,
      timeoutMs: 80_000,
    });
    const map = JSON.parse(content) as { units: Subject["units"]; tags: { i: number; unit_id: string; topic: string }[] };

    // Repair tags that point at a unit/topic that doesn't exist, so scoring never breaks.
    const units = map.units.filter((u) => u.topics.length);
    const tagByIndex = new Map(map.tags.map((t) => [t.i, t]));
    const fix = (t?: { unit_id: string; topic: string }) => {
      const unit = units.find((u) => u.id === t?.unit_id) ?? units[0];
      const topic = unit.topics.find((x) => x.toLowerCase() === t?.topic.toLowerCase()) ?? unit.topics[0];
      return { unit_id: unit.id, topic };
    };

    let i = 0;
    const tagged: Paper[] = papers.map((p) => ({
      file: p.file,
      session: p.session,
      year: p.year,
      questions: p.questions.map((q) => ({ ...q, ...fix(tagByIndex.get(i++)) })),
    }));
    const subject: Subject = { code: body.code?.trim() || "", name: body.name.trim(), units };
    return Response.json({ subject, papers: tagged });
  } catch (e) {
    console.error("build-subject failed", e);
    return Response.json({ error: "The AI model could not build the syllabus map. Please try again." }, { status: 502 });
  }
}
