"""Quick check that the Adaption key works: list hosted models and run one chat completion."""
from pathlib import Path

from dotenv import load_dotenv
from adaption import Adaption

load_dotenv(Path(__file__).resolve().parent.parent / ".env")
client = Adaption()

models = client.models.list(type="hosted").data
print("hosted models:", [getattr(m, "id", m) for m in models])

resp = client.chat.completions.create(
    model="deepseek-v4-flash",
    messages=[{"role": "user", "content": "Reply with exactly: ok"}],
    max_tokens=400,
)
print("chat:", repr(resp.choices[0].message.content)); print(resp.choices[0].finish_reason, resp.usage)
