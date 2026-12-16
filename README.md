# ExamRadar

**Predict your GTU exam from past papers, practise on AI-generated papers, and get your answers marked.**

🔗 **Live demo:** https://examradar-six.vercel.app
🏷️ **Theme:** Student Life & Learning · Rack It Up 2026
🤖 **AI:** built on [Adaption](https://adaptionlabs.ai) (Forge, hosted models, AutoScientist)

![ExamRadar home page](docs/screenshots/home.png)

---

## The problem

It's the night before a GTU exam. A student has 8 years of past papers as PDFs, a syllabus of 50+ topics and no time. Seniors say "this topic always comes", but nobody can say how often, how recently or for how many marks. Students either read everything or gamble.

**Who it's for:** engineering students at Gujarat Technological University (and any university that publishes past papers), especially those revising at the last minute.

## What ExamRadar does

| | Feature | What the student gets |
|---|---|---|
| 🎯 | **Hot topic prediction** | Every syllabus topic ranked 0–100 with a reason you can check: *"Asked in 12/12 papers · 5 of last 5 · ~5.8 marks/paper · last: W2026"* |
| 📊 | **Proven on real exams (backtest)** | ExamRadar predicts every past exam using only the papers before it. Its top 10 topics covered **50% of the marks** across 21 GTU exams, against 28% for 10 random topics (**1.8× better**) |
| 🗺️ | **Unit heatmap** | Marks from each unit in every paper, so you can see where the marks are |
| 🔁 | **Repeated questions** | Near-identical questions asked in 3+ papers, grouped together: prepare these first |
| 📝 | **Practice paper generator** | A fresh 70-mark paper in exact GTU format (Q1–Q5 with OR choices), built from the predicted topics. Every question says why it was picked |
| 💡 | **Model answers** | Sized to the marks: about 100 words for 3 marks and about 400 for 7, with tables, code or worked steps |
| ✍️ | **Self-test with AI marking** | Take the paper as a timed test, type your answers, and get marks for each answer, the points you covered and missed, a tip, a breakdown by unit and the topics to revise |
| 🧭 | **Exam readiness and weak-topic drills** | Results build up per topic across tests. ExamRadar shows your readiness for the likely exam and your weakest topics, and one click makes a short drill on exactly those: predict → test → fix → re-test |
| ➕ | **Add your own subject** | Upload past-paper PDFs for any subject. ExamRadar reads them, builds the syllabus map and gives you all of the above. Saved only in your browser |

Live now: **Computer Networks (3150710), Advanced Java (3160707), System Software (3160715)**: 33 papers, 830 questions, Winter 2020 to Winter 2026.

## Screenshots

**Hot topics, unit heatmap and repeated questions** (Computer Networks, 12 papers)
![Hot topics dashboard](docs/screenshots/hot-topics.png)

**Self-test results:** score, marks by unit and the topics to revise
![Test results](docs/screenshots/test-results.png)

**AI marking for each answer:** marks, points covered and missed, and a tip
![Answer feedback](docs/screenshots/answer-feedback.png)

## How it works

```mermaid
flowchart LR
  A[GTU past paper PDFs] --> B[Adaption Forge<br/>unstructured → rows]
  A --> C[Text extraction +<br/>Adaption hosted model<br/>strict JSON schema]
  C --> D[830 questions<br/>tagged unit · topic · type]
  D --> E[Scoring engine<br/>marks · frequency · recency]
  E --> J[Backtest on past exams<br/>chooses the weights]
  E --> F[Next.js app on Vercel]
  F -- generate / answer / grade --> G[Adaption Chat Completions]
  D --> H[Fine-tuning dataset<br/>1,510 rows] --> I[Adaption AutoScientist<br/>Qwen3.5-4B LoRA]
```

1. **Read.** Each paper becomes structured questions: number, part, OR flag, text, marks and type (theory, compare, numerical, program, diagram).
2. **Map.** Each question is tagged with one syllabus unit and topic using an Adaption-hosted model with strict JSON-schema output. Every tag is checked against the syllabus (0 invalid tags out of 830).
3. **Predict.** The likelihood score for each topic is transparent:

   ```
   score = 100 × (0.65 × min(marks_per_paper / 10, 1) + 0.30 × frequency + 0.05 × recency)
   recency   = Σ weights of papers that asked it / Σ all weights   (newest = 1, each older paper × 0.6)
   frequency = papers that asked it / total papers
   OR alternatives count half, since students can skip them
   ```
4. **Check the predictions (backtest).** For every past exam, topics are ranked using only the older papers, and we measure how many of that exam's marks the top 10 covered (`web/src/lib/backtest.ts`, shown on every subject page).

   | Subject | Exams tested | Top-10 coverage | 10 random topics |
   |---|---|---|---|
   | Computer Networks | 8 | 49.6% | 27.8% |
   | Advanced Java | 7 | 45.4% | 25.6% |
   | System Software | 6 | 57.2% | 31.3% |
   | **All** | **21** | **50.4%** | **28.0%** |

   The backtest also changed our formula. Our first weights (45% recency, 35% frequency, 20% marks) covered only 46.3%, which is *worse* than ranking by frequency alone (49.1%). In GTU papers, how often a topic comes and how many marks it carries matter far more than whether it came last time. We searched the weights on the backtest and **cross-validated by subject**: weights tuned on two subjects were tested on the third. They beat the old weights on all three held-out subjects (50.5% vs 46.9% on average), so the gain isn't fitted to one subject.
5. **Practise.** The paper generator is grounded in the topic statistics and in real past questions as style examples. It follows the exact GTU 25-item, 70-mark structure, and no topic is used more than twice.
6. **Grade.** Each typed answer is marked against GTU marking norms by an Adaption model with structured output. The marks are clamped to the question's maximum, the verdict label is derived from the score, and instructions hidden inside an answer are ignored.
7. **Coach.** Each test's marks are saved per topic (average of the last 3 results). **Readiness** is your marks on the 15 most likely topics, weighted by likelihood, with untested topics counting as 0. The drill picks your weakest topics, ranked by weakness × likelihood, and tops up with likely topics you haven't tested yet. It asks one basics question and one exam-style question per topic.

### Reliability and cost control

- **Rate limits:** per IP per hour (for example 15 papers and 150 gradings), plus a global daily cap on AI calls (`DAILY_AI_CALL_CAP`, default 1500) so the credits can't be drained.
- **Caching:** model answers are shared by everyone. An identical answer to the same question gets the same mark instantly and costs nothing, and the same uploaded PDF isn't extracted twice.
- **Failover:** every model call has a time limit and falls back from `glm-5.3-flash` to `qwen3.8-27b`. If both fail, built-in subjects serve a ready-made paper with a notice, so the app never just breaks.
- **Validation:** request bodies are size-capped and type-checked. Student-added subjects are sanitised before they reach a prompt.
- Uses **Upstash Redis** (`KV_REST_API_URL` and `KV_REST_API_TOKEN`) when it's connected, so limits and cache are shared across serverless instances. Without it, everything falls back to memory.

### How we used Adaption

| Adaption feature | How ExamRadar uses it |
|---|---|
| **Forge** (Adaptive Data, unstructured documents) | All 33 past-paper PDFs went through Forge (57 pages → 57 dataset rows). Forge also handles scanned papers. |
| **Hosted Chat Completions** (`glm-5.3-flash`, falling back to `qwen3.8-27b`) | Powers every live AI feature: question extraction, syllabus mapping, practice papers, model answers and grading |
| **AutoScientist** (fine-tuning) | Fine-tuned **Qwen3.5-4B** (LoRA) on 1,510 instruction rows built from our tagged questions, covering two tasks: classify a question to unit/topic, and write a question in GTU style |

### Evaluation (be honest about the model)

Held-out test: the **newest paper of each subject** (74 questions), never used for training. Labels were produced by the model and then **reviewed by hand** (3 corrected, 1 dropped).

| Model (zero-shot, hosted on Adaption) | Unit accuracy | Topic accuracy |
|---|---|---|
| qwen3.8-27b | 98.6% | **78.4%** |
| gemma-4-26b-a4b-it | 98.6% | 70.3% |
| deepseek-v4-flash | 87.8% | 62.2% |

**What we learned:** picking the unit is nearly solved, but getting the exact topic is not. Even strong models miss about 1 in 5. Our first AutoScientist fine-tune (Qwen3.5-4B, 1 iteration) reached a **27% win rate** against its base model, so it did **not** beat the base yet. We think mixing two tasks in a small dataset was the cause. Fine-tuned checkpoints also can't be served from Adaption's hosted API today, so **the live app uses hosted base models grounded with our data**, and the fine-tune stays an experiment (see Roadmap).

## Tech stack

- **Frontend and API:** Next.js 16 (App Router, Cache Components), React 19, TypeScript, Tailwind CSS 4
- **AI:** Adaption: OpenAI-compatible Chat Completions with JSON-schema structured output, Forge, AutoScientist
- **PDF parsing:** `unpdf` in the browser-upload flow, `pdftotext` in the offline pipeline
- **Data pipeline:** Python 3.12, `adaption` SDK, managed with `uv`
- **Hosting:** Vercel. Subject pages are pre-rendered as static pages and the AI endpoints run as serverless functions
- **Storage:** none on the server. Student-added subjects and test history live in the browser's `localStorage`

## Project structure

```
examradar/
├─ web/                         # Next.js app (Vercel root directory)
│  └─ src/
│     ├─ app/
│     │  ├─ page.tsx                    # landing page
│     │  ├─ subject/[code]/page.tsx     # built-in subject dashboard (static)
│     │  ├─ add/page.tsx                # upload your own papers
│     │  ├─ my/                         # your saved subjects
│     │  ├─ how-it-works/page.tsx
│     │  └─ api/
│     │     ├─ generate-paper/route.ts  # practice paper
│     │     ├─ answer/route.ts          # model answer
│     │     ├─ grade/route.ts           # AI marking
│     │     ├─ extract-paper/route.ts   # PDF → questions
│     │     └─ build-subject/route.ts   # syllabus map + tagging
│     ├─ components/                    # HotTopics, Heatmap, PaperGenerator, SubjectDashboard…
│     ├─ lib/                           # scoring.ts, backtest.ts, progress.ts, guard.ts, validate.ts, adaption.ts, data.ts…
│     └─ data/                          # questions.json, syllabus.json, fallback-papers.json (built into the app)
├─ scripts/                     # Adaption data pipeline (Python)
│  ├─ extract.py               # PDFs → tagged questions (data/questions.json)
│  ├─ forge.py                 # Adaption Forge: upload, quote, extract, download
│  ├─ build_dataset.py         # fine-tuning train/eval split (held out by paper)
│  ├─ train.py                 # Adaption AutoScientist: upload, start, status, download
│  └─ evaluate.py              # unit/topic accuracy on the held-out papers
└─ data/
   ├─ raw/                     # GTU past papers (public PDFs)
   ├─ syllabus.json            # units and topics for each subject
   └─ questions.json           # 830 extracted, tagged questions
```

## Run it locally

**Requirements:** Node 20+, an Adaption API key (from adaptionlabs.ai → Settings → API keys).

```bash
git clone <this-repo> && cd examradar/web
npm install
echo "ADAPTION_API_KEY=your_key_here" > .env.local
npm run dev          # http://localhost:3000
```

**Deploying to Vercel:** import the repo, set **Root Directory = `web`**, add the `ADAPTION_API_KEY` environment variable, then deploy. Optional: connect **Upstash Redis** (Vercel → Storage, free tier) so rate limits and the cache are shared across instances, and set `DAILY_AI_CALL_CAP`.

### Rebuild the data (optional)

Requires Python 3.12+, [uv](https://docs.astral.sh/uv/) and `pdftotext` (poppler).

```bash
cp .env.example .env                 # add your ADAPTION_API_KEY
cd scripts
uv run python -I extract.py          # data/raw/*.pdf → data/questions.json (cached per paper)
cp ../data/questions.json ../data/syllabus.json ../web/src/data/

# Adaption track
uv run python -I forge.py quote              # upload to Forge, print credit quote
uv run python -I forge.py launch <dataset>   # run extraction
uv run python -I build_dataset.py            # data/train.jsonl, data/eval.jsonl
uv run python -I train.py upload             # raw-ingest training rows
uv run python -I train.py start <dataset> Qwen/Qwen3.5-4B 1
uv run python -I evaluate.py                 # baseline accuracy
```

To add a built-in subject: put its PDFs in `data/raw/<Folder>/`, add its units and topics to `data/syllabus.json`, then run `extract.py`.

## Limitations

- Predictions are **study guidance, not a guarantee**. They show patterns in past papers.
- Browser uploads need **text PDFs** (scanned papers are supported in the offline Forge pipeline, not yet in live upload). Maximum 4 MB per file and 15 papers.
- Answers are typed, so diagrams have to be described in words.
- Uploaded subjects are stored per browser and don't sync across devices.

## Roadmap

- Retrain with a classification-only dataset and a larger base model, then serve the fine-tuned model when hosted serving becomes available
- Handwritten answer upload (photo → vision model → grading)
- Explanations in Hindi and Gujarati using Adaption's translate and localize
- Study planner built around your exam date, readiness and weak topics
- Optional accounts to sync progress across devices
- More GTU branches and other universities (Mumbai University, SPPU, AKTU)

## Built during the hackathon

All code was written during Rack It Up 2026 (11–13 Dec 2026). The commit history shows the timeline. GTU past papers are publicly available from GTU. ExamRadar is an independent student project, not affiliated with GTU, and its practice papers are clearly marked as unofficial.
