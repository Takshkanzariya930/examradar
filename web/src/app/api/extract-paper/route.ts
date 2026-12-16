import { extractText, getDocumentProxy } from "unpdf";
import { chat } from "@/lib/adaption";
import { cacheGet, cacheKey, cacheSet, limit } from "@/lib/guard";

export const maxDuration = 120;

const MAX_BYTES = 4 * 1024 * 1024; // Vercel request bodies are capped at 4.5 MB

const SCHEMA = {
  name: "paper",
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["subject_name", "subject_code", "session", "year", "questions"],
    properties: {
      subject_name: { type: "string" },
      subject_code: { type: "string", description: "Empty string if not printed" },
      session: { type: "string", enum: ["Summer", "Winter"] },
      year: { type: "integer" },
      questions: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["q", "part", "is_or", "text", "marks", "type"],
          properties: {
            q: { type: "integer" },
            part: { type: "string" },
            is_or: { type: "boolean" },
            text: { type: "string" },
            marks: { type: "number" },
            type: { type: "string", enum: ["theory", "compare", "numerical", "program", "diagram"] },
          },
        },
      },
    },
  },
};

export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return Response.json({ error: "No file uploaded" }, { status: 400 });
  if (file.size > MAX_BYTES) return Response.json({ error: `${file.name} is larger than 4 MB` }, { status: 413 });
  if (!file.name.toLowerCase().endsWith(".pdf")) return Response.json({ error: `${file.name} is not a PDF` }, { status: 415 });

  const bytes = new Uint8Array(await file.arrayBuffer());
  // Many students upload the same GTU papers: reuse the extraction for an identical file.
  const key = cacheKey("extract", Buffer.from(bytes).toString("base64"));
  const cached = await cacheGet<object>(key);
  if (cached) return Response.json({ file: file.name, ...cached });

  let text: string;
  try {
    const pdf = await getDocumentProxy(bytes);
    text = (await extractText(pdf, { mergePages: true })).text;
  } catch {
    return Response.json({ error: `Could not read ${file.name}. Is it a valid PDF?` }, { status: 422 });
  }
  if (text.replace(/\s/g, "").length < 200) {
    return Response.json(
      { error: `${file.name} looks like a scanned image with no text layer. Upload a text PDF for now.` },
      { status: 422 },
    );
  }

  const limited = await limit(req, "extract-paper");
  if (limited) return limited;

  const system = `You convert university exam papers (mostly GTU, Gujarat Technological University) into structured JSON.
Extract EVERY question exactly as written (fix only obvious spacing glitches). If a part holds several numbered mini-questions, emit each as its own item (parts a1, a2...) and split the marks.
Mark OR alternatives with is_or=true and keep the same q number. Read the session (Summer/Winter) and year from the header; if only a date is printed, months Mar-Jul = Summer, Oct-Feb = Winter.`;

  try {
    const content = await chat({
      messages: [{ role: "system", content: system }, { role: "user", content: text.slice(0, 60000) }],
      schema: SCHEMA,
      maxTokens: 16000,
      temperature: 0,
      timeoutMs: 55_000,
    });
    const paper = JSON.parse(content) as object;
    await cacheSet(key, paper, 30 * 86_400);
    return Response.json({ file: file.name, ...paper });
  } catch (e) {
    console.error("extract-paper failed", e);
    return Response.json({ error: `The AI model could not read ${file.name}. Please try again.` }, { status: 502 });
  }
}
