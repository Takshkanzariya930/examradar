"""Send the raw GTU papers through Adaption Forge (unstructured docs -> dataset rows).

  uv run python -I forge.py quote            # zip + upload + print credit quote (no spend)
  uv run python -I forge.py launch <id>      # start extraction (per page) and wait
  uv run python -I forge.py download <id>    # save rows to data/forge_rows.jsonl
"""
import sys
import time
import zipfile
from pathlib import Path

from dotenv import load_dotenv
from adaption import Adaption

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")
client = Adaption(timeout=300)


def quote():
    zpath = ROOT / "data" / "gtu_papers.zip"
    with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED) as z:
        for pdf in sorted((ROOT / "data" / "raw").rglob("*.pdf")):
            z.write(pdf, pdf.relative_to(ROOT / "data" / "raw"))
    ds = client.datasets.upload_file(zpath, name="gtu-past-papers")
    print("dataset_id:", ds.dataset_id)
    for _ in range(60):
        q = client.datasets.get_preprocessing_credits(ds.dataset_id)
        if getattr(q, "is_final", False):
            break
        time.sleep(3)
    print(q)


def launch(dataset_id: str):
    print(client.datasets.launch_preprocessing(dataset_id, preprocessing_mode="per_page"))
    status = client.datasets.wait_for_completion(dataset_id, timeout=1800)
    print(status)


def download(dataset_id: str):
    out = ROOT / "data" / "forge_rows.jsonl"
    client.datasets.download(dataset_id, file_format="jsonl").write_to_file(out)
    print("saved", out, sum(1 for _ in out.open()))


if __name__ == "__main__":
    cmd, *rest = sys.argv[1:]
    {"quote": quote, "launch": launch, "download": download}[cmd](*rest)
