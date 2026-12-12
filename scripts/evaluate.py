"""Evaluate question -> (unit, topic) classification on the held-out newest paper of each subject.

Gold labels = model-tagged labels hand-reviewed (fixes below). Scores unit accuracy and topic accuracy.

  uv run python -I evaluate.py                 # hosted baselines
Writes data/eval_results.json
"""
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from dotenv import load_dotenv
from adaption import Adaption

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")
client = Adaption(timeout=120)

FIXES = {0: "U1 | Physical layer & transmission basics", 23: "U1 | Network devices"}
DROP = {19}  # framing: not in the syllabus topic list

rows = []
for i, line in enumerate((ROOT / "data" / "eval.jsonl").open()):
    if i in DROP:
        continue
    r = json.loads(line)
    gold = FIXES.get(i, " | ".join(r["completion"].split(" | ")[:2]))
    rows.append({"prompt": r["prompt"], "gold": gold, "subject": r["subject"]})


def norm(s: str):
    parts = [p.strip() for p in s.strip().splitlines()[0].split("|")] if s else []
    return (parts[0] if parts else "", parts[1].lower() if len(parts) > 1 else "")


def predict(model: str, prompt: str) -> str:
    try:
        r = client.chat.completions.create(
            model=model, messages=[{"role": "user", "content": prompt}], max_tokens=2000, temperature=0, reasoning_effort="low"
        )
        return r.choices[0].message.content or ""
    except Exception as e:
        return f"ERR {e}"


def score(model: str):
    with ThreadPoolExecutor(12) as pool:
        preds = list(pool.map(lambda r: predict(model, r["prompt"]), rows))
    unit = topic = 0
    for r, p in zip(rows, preds):
        gu, gt = norm(r["gold"])
        pu, pt = norm(p)
        unit += gu == pu
        topic += gu == pu and gt == pt
    n = len(rows)
    res = {"model": model, "n": n, "unit_acc": round(unit / n, 3), "topic_acc": round(topic / n, 3)}
    print(res, flush=True)
    return res


if __name__ == "__main__":
    results = [score(m) for m in ["gemma-4-26b-a4b-it", "qwen3.8-27b", "deepseek-v4-flash"]]
    (ROOT / "data" / "eval_results.json").write_text(json.dumps({"baselines": results}, indent=1))
