import { chat } from "@/lib/adaption";
import { getSubject } from "@/lib/data";
import { cacheGet, cacheKey, cacheSet, limit } from "@/lib/guard";
import { cleanMarks } from "@/lib/validate";

export const maxDuration = 90;

const LENGTH: Record<number, string> = {
  3: "about 80-120 words: a crisp definition plus 3-4 key points",
  4: "about 150-200 words: short explanation with points or a small comparison table",
  7: "about 350-450 words: headings, step-by-step explanation, a labelled diagram drawn as a simple text/ASCII sketch or table where useful, and an example",
};

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { code?: string; name?: string; question?: string; marks?: number } | null;
  const name = typeof body?.name === "string" ? body.name.slice(0, 120) : "";
  const subject = getSubject(String(body?.code ?? "")) ?? (name ? { name, code: "" } : undefined);
  const question = typeof body?.question === "string" ? body.question.trim().slice(0, 2000) : "";
  const marks = cleanMarks(body?.marks);
  if (!subject || !question) return Response.json({ error: "Bad request" }, { status: 400 });

  // Model answers don't depend on the student, so everyone shares them.
  const key = cacheKey("answer", subject.code, subject.name, question, marks);
  const cached = await cacheGet<string>(key);
  if (cached) return Response.json({ answer: cached, cached: true });
  const limited = await limit(req, "answer");
  if (limited) return limited;

  const system = `You are a GTU topper writing a model answer for "${subject.name}"${subject.code ? ` (${subject.code})` : ""}.
Write what earns full marks in a GTU exam for a ${marks}-mark question: ${LENGTH[marks] ?? LENGTH[4]}.
Use Markdown. If it is a programming question, give complete, compilable code with brief comments. If numerical, show every step.
Be accurate; do not invent facts. End with one line starting "**Exam tip:**".`;

  try {
    const answer = await chat({
      messages: [{ role: "system", content: system }, { role: "user", content: question }],
      maxTokens: 6000,
      temperature: 0.3,
      timeoutMs: 35_000,
    });
    await cacheSet(key, answer);
    return Response.json({ answer });
  } catch (e) {
    console.error("answer failed", e);
    return Response.json({ error: "The AI model is busy. Please try again." }, { status: 502 });
  }
}
