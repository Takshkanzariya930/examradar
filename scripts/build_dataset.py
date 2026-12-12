"""Build the fine-tuning dataset from the tagged GTU questions.

Two tasks per question (instruction format, prompt/completion):
  1. classify: question -> "U3 | TCP flow control | theory"
  2. generate: subject + topic + marks + type -> a real GTU question

Held-out split is by PAPER (the newest paper of each subject) so the eval measures
prediction on an unseen exam, not memorised rows.

Writes data/train.jsonl, data/eval.jsonl
"""
import json
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
random.seed(7)

papers_by_code = json.loads((ROOT / "data" / "questions.json").read_text())
subjects = {s["code"]: s for s in json.loads((ROOT / "data" / "syllabus.json").read_text())["subjects"]}


def classify_prompt(subj: dict, text: str) -> str:
    units = "\n".join(f'{u["id"]} {u["name"]}: ' + "; ".join(u["topics"]) for u in subj["units"])
    return (
        f'Classify this GTU {subj["name"]} ({subj["code"]}) exam question.\n'
        f"Syllabus:\n{units}\n\n"
        f"Question: {text}\n\n"
        "Answer as: <unit_id> | <topic copied from syllabus> | <type: theory/compare/numerical/program/diagram>"
    )


def generate_prompt(subj: dict, q: dict) -> str:
    return (
        f'Write one GTU-style {int(q["marks"])}-mark {q["type"]} question for {subj["name"]} ({subj["code"]}) '
        f'on the topic "{q["topic"]}" ({q["unit_id"]}).'
    )


train, evals = [], []
for code, papers in papers_by_code.items():
    subj = subjects[code]
    newest = max(papers, key=lambda p: (p["year"], p["session"] == "Winter"))
    for p in papers:
        for q in p["questions"]:
            label = f'{q["unit_id"]} | {q["topic"]} | {q["type"]}'
            c_row = {"prompt": classify_prompt(subj, q["text"]), "completion": label, "task": "classify", "subject": code}
            if p is newest:
                evals.append(c_row | {"paper": f'{p["session"]} {p["year"]}'})
            else:
                train.append(c_row)
                train.append({"prompt": generate_prompt(subj, q), "completion": q["text"], "task": "generate", "subject": code})

random.shuffle(train)
for name, rows in [("train", train), ("eval", evals)]:
    path = ROOT / "data" / f"{name}.jsonl"
    with path.open("w") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    print(name, len(rows), "rows ->", path)
