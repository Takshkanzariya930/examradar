"""Extract + tag every question from the GTU past papers.

pdftotext -> Adaption hosted chat completions (structured JSON) -> data/questions.json

Usage: uv run python -I extract.py [--only CN] [--limit 1]
"""
import argparse
import json
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

from dotenv import load_dotenv
from adaption import Adaption

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
OUT = ROOT / "data" / "questions.json"
CACHE = ROOT / "data" / "cache"
MODELS = ["glm-5.3-flash", "qwen3.8-27b"]  # fastest first, fallback second

load_dotenv(ROOT / ".env")
client = Adaption(timeout=300)

SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "required": ["session", "year", "questions"],
    "properties": {
        "session": {"type": "string", "enum": ["Summer", "Winter"]},
        "year": {"type": "integer"},
        "questions": {
            "type": "array",
            "items": {
                "type": "object",
                "additionalProperties": False,
                "required": ["q", "part", "is_or", "text", "marks", "unit_id", "topic", "type"],
                "properties": {
                    "q": {"type": "integer", "description": "Main question number, e.g. 2 for Q.2"},
                    "part": {"type": "string", "description": "a, b or c (append sub-number like a1, a2 when a part holds several mini-questions)"},
                    "is_or": {"type": "boolean", "description": "true if this is the OR alternative"},
                    "text": {"type": "string"},
                    "marks": {"type": "number"},
                    "unit_id": {"type": "string"},
                    "topic": {"type": "string", "description": "Exactly one topic string copied from the syllabus list"},
                    "type": {"type": "string", "enum": ["theory", "compare", "numerical", "program", "diagram"]},
                },
            },
        },
    },
}


def pdf_text(path: Path) -> str:
    return subprocess.run(["pdftotext", "-layout", str(path), "-"], capture_output=True, text=True, check=True).stdout


def syllabus_block(subject: dict) -> str:
    lines = []
    for u in subject["units"]:
        lines.append(f'{u["id"]} {u["name"]}:')
        lines.extend(f"  - {t}" for t in u["topics"])
    return "\n".join(lines)


def extract(path: Path, subject: dict) -> dict:
    cache_file = CACHE / f'{subject["code"]}__{path.stem}.json'
    if cache_file.exists():
        return json.loads(cache_file.read_text())

    system = (
        "You convert Gujarat Technological University (GTU) exam papers into structured JSON. "
        "Extract EVERY question exactly as written (fix only obvious OCR/spacing glitches). "
        "If one part holds several numbered mini-questions (e.g. '1) ... 2) ... 3)'), emit each as its own item "
        "with parts a1, a2, a3 and split the marks between them. Mark OR alternatives with is_or=true. "
        "Tag each question with the single best matching unit_id and topic from this syllabus "
        "(copy the topic text exactly):\n\n" + syllabus_block(subject)
    )
    data, last_err = None, None
    for model in MODELS:
        try:
            resp = client.chat.completions.create(
                model=model,
                messages=[
                    {"role": "system", "content": system},
                    {"role": "user", "content": pdf_text(path)},
                ],
                response_format={"type": "json_schema", "json_schema": {"name": "paper", "strict": True, "schema": SCHEMA}},
                max_tokens=16000,
                temperature=0,
                reasoning_effort="low",
            )
            data = json.loads(resp.choices[0].message.content or "")
            data["model"] = model
            break
        except Exception as e:
            last_err = e
    if data is None:
        raise RuntimeError(f"all models failed: {last_err}")
    data["file"] = path.name
    CACHE.mkdir(parents=True, exist_ok=True)
    cache_file.write_text(json.dumps(data, indent=1, ensure_ascii=False))
    return data


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", help="subject folder, e.g. CN")
    ap.add_argument("--limit", type=int, default=0)
    args = ap.parse_args()

    syllabus = json.loads((ROOT / "data" / "syllabus.json").read_text())
    jobs = []
    for subj in syllabus["subjects"]:
        if args.only and subj["folder"] != args.only:
            continue
        pdfs = sorted((RAW / subj["folder"]).glob("*.pdf"))
        if args.limit:
            pdfs = pdfs[: args.limit]
        jobs += [(p, subj) for p in pdfs]

    results: dict[str, list] = {}
    with ThreadPoolExecutor(max_workers=8) as pool:
        futs = {pool.submit(extract, p, s): (p, s) for p, s in jobs}
        for f in as_completed(futs):
            p, s = futs[f]
            try:
                paper = f.result()
                results.setdefault(s["code"], []).append(paper)
                print(f'ok  {s["folder"]}/{p.name}: {paper["session"]} {paper["year"]}, {len(paper["questions"])} questions')
            except Exception as e:  # keep going; rerun picks up from cache
                print(f'ERR {s["folder"]}/{p.name}: {e}', file=sys.stderr)

    existing = json.loads(OUT.read_text()) if OUT.exists() else {}
    for code, papers in results.items():
        papers.sort(key=lambda d: (d["year"], d["session"] == "Winter"))
        existing[code] = papers
    OUT.write_text(json.dumps(existing, indent=1, ensure_ascii=False))
    print(f"wrote {OUT}")


if __name__ == "__main__":
    main()
