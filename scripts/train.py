"""Fine-tune with Adaption AutoScientist on data/train.jsonl.

  uv run python -I train.py upload            # raw-ingest train.jsonl, prints dataset id
  uv run python -I train.py models            # trainable base models
  uv run python -I train.py start <dataset> <model> [iterations]
  uv run python -I train.py status <run_id>
  uv run python -I train.py download <run_id>
"""
import json, sys
from pathlib import Path
from dotenv import load_dotenv
from adaption import Adaption

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")
client = Adaption(timeout=300)

def upload():
    src = ROOT / "data" / "train.jsonl"
    slim = ROOT / "data" / "train_upload.jsonl"
    with src.open() as f, slim.open("w") as out:
        for line in f:
            r = json.loads(line)
            out.write(json.dumps({"prompt": r["prompt"], "completion": r["completion"]}, ensure_ascii=False) + "\n")
    ds = client.datasets.upload_file(slim, name="examradar-gtu-train", processing_mode="raw",
                                     column_mapping={"prompt": "prompt", "completion": "completion"})
    print("dataset_id:", ds.dataset_id)
    print(client.datasets.wait_for_completion(ds.dataset_id, timeout=900))

def models():
    for m in client.autoscientist.list_models().data if hasattr(client.autoscientist.list_models(), "data") else client.autoscientist.list_models():
        print(m)

def start(dataset_id, model, iterations="1"):
    run = client.autoscientist.create(dataset_id=dataset_id, model=model, training_method="instruction",
                                      max_iterations=float(iterations))
    print(run)

def status(run_id):
    print(client.autoscientist.get(run_id))

def download(run_id):
    out = ROOT / "data" / "model" / "best-checkpoint.tgz"
    out.parent.mkdir(exist_ok=True)
    with client.autoscientist.with_streaming_response.download(run_id) as r:
        r.stream_to_file(out)
    print("saved", out)

if __name__ == "__main__":
    cmd, *rest = sys.argv[1:]
    {"upload": upload, "models": models, "start": start, "status": status, "download": download}[cmd](*rest)
