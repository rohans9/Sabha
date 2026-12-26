# सभा — They Argue. They Concede. You Decide.

**Sarvam Year-End Hackathon · Resolution 05 — Stop Procrastinating**

**Try it live:** [sabha-council.onrender.com](https://sabha-council.onrender.com/) — add your own
Sarvam key once (it stays in your browser), and the council is yours. First visit after a quiet
spell wakes the free server, so give it ~30–60 seconds.

**Watch it in action:** [▶ on YouTube](https://youtu.be/l4MhEZw8ii8) — a dilemma convened into a council, live. ([mp4](docs/demo.mp4))

You bring a dilemma. Sabha assembles a council of 3–7 AI members around an oval
table — each with a name, a stake, and a private condition for changing their
mind. They introduce themselves in their own voices, argue by replying *to each
other by name*, and **visibly change their minds** as the debate moves them.

Most AI debates are theatre: positions are assigned, "opponents" politely take
turns, and the conclusion was decided before anyone spoke. Sabha is built
around the opposite bet — **independence first, persuasion second, and a
visible receipt for every change of heart.**

And the task it gets done for you is the one people put off most: *deciding*.
"I should really figure out whether to move / quit / ask" becomes a convened
council, a heard argument, and a checklist of next steps you can act on today.

![Intake — what are you torn between?](docs/screenshots/intake-v2.png)

## What makes it different

**1 · The room is real.** One Sarvam-105B call casts the whole council from
your dilemma: a parent in Pune, an engineer who moved to Tokyo, a caretaker, a
counsellor — stakeholders, not personas. Each writes a **blind opening** in
parallel, before hearing anyone.

**2 · Replies have targets.** Round one runs back around the table; each
member challenges whoever they're *furthest from*. Prism reads the exchange and
names the exact sentence being answered — a spark carries it across the table
on a speaking arc.

**3 · Every turn is scored.** After each turn, one Prism call re-estimates
every member's probability over the options. Rings around avatars move, the
Live Consensus meter updates, and shifts surface as percentage pills —
`+27%`, `−8%` — on the seats that moved.

**4 · The council asks *you*.** After round one, the least-settled member asks
the one fact the table is missing. Answer by voice (Saaras), text, or an
option — and watch the whole table re-score against your answer in real time.

**5 · Verdicts stay honest.** The council concludes in its own words, separates
what settled from what didn't, and names the disagreements it could not close.
A trajectory chart plots every member's mind across every scoring pass. Then
you can push back — a *what if*, or call on one member — and watch it re-score
again.

| The debate | The check-in answer lands |
|---|---|
| ![Debate with speaking arcs and shift pills](docs/screenshots/debate-v2.png) | ![Re-score after the user's answer](docs/screenshots/answer-v2.png) |

| The council asks you | The verdict |
|---|---|
| ![Check-in question](docs/screenshots/checkin-v2.png) | ![Verdict and trajectory](docs/screenshots/verdict-v2.png) |

**6 · Every shift has a receipt.** Click any member — or any shift pill — to
open their trace: what they care about, the private condition that would change
their mind, where they stand now, and a chronological receipt timeline linking
every shift to the line that caused it.

![Trace drawer — Ravi's receipt timeline](docs/screenshots/trace-v2.png)

![Mind-shift trajectory across every Prism pass](docs/screenshots/chart-v2.png)

## Under the hood

Everything runs on Sarvam. Nothing else generates text, judgements, or speech.

| Model | Role in Sabha |
|---|---|
| **Sarvam 105B** | Casts the council, writes every turn, the check-in, the verdict, follow-ups — streamed over SSE or strict JSON-schema |
| **Sarvam Prism** | All judgements: per-member stance probabilities after every turn, delivery tone, and which sentence a reply answers — the whole table in **one** request per turn |
| **Saaras v4** | Speech-in: dictate your dilemma or answer the check-in aloud — in any language, translated to English on the way in |
| **Bulbul v4 Pro** | Speech-out: each member speaks in an assigned voice, with tone tags from Prism (`<sad>`, `<shout>`, …) |
| **Mayura / Sarvam Translate** | The all-language bridge: detects your language, hands the council an English dilemma, and translates every line back before display and speech |

**Speak any language.** Write your dilemma in any of the twelve languages
below — the council debates in English internally, and every intro, turn,
check-in and the verdict comes back in *your* language. Voice answers are
translated back to English on the way in, so the debate pipeline never
changes.

| Tier | Languages |
|---|---|
| **Understood · on-screen text** | English · हिन्दी Hindi · বাংলা Bangla · தமிழ் Tamil · తెలుగు Telugu · ಕನ್ನಡ Kannada · മലയാളം Malayalam · मराठी Marathi · ଓଡ଼ିଆ Odia · ਪੰਜਾਬੀ Punjabi · ગુજરાતી Gujarati · অসমীয়া Assamese |
| **Spoken aloud natively** | English · हिन्दी Hindi · தமிழ் Tamil — more slot in as Bulbul voices are verified per language |

Languages beyond the native-voice tier still get fully translated on screen;
the spoken track stays English until a voice is cast for that language.

The voice chain degrades gracefully — v4 Pro → Bulbul Flash → text-only — so a
slow or rate-limited TTS never stops the debate. The header always shows which
engine is live.

```
Browser (owns the session)          FastAPI (stateless)
┌────────────────────────┐          ┌──────────────────────────┐
│ store · director       │  SSE     │ /api/turn    → 105B      │
│ prefetch 2 turns ahead │ ───────► │ /api/score   → Prism ×1  │
│ audio cache + player   │  JSON    │ /api/checkin → 105B      │
│ mic (Saaras via /stt)  │ ───────► │ /api/verdict → 105B      │
└────────────────────────┘          │ /api/tts     → v4 Pro    │
                                    └──────────────────────────┘
```

The browser sends the full context with every request, so the backend stores
nothing between calls — just a speech LRU cache and a memo of which TTS engine
is currently usable.

## Run it

```bash
# 1 · Backend
cd backend
python -m venv .venv && . .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                             # put your SARVAM_API_KEY in
uvicorn app.main:app --port 8000

# 2 · Frontend
cd frontend
npm install
npm run dev                                      # → http://localhost:5173
```

**Demo with zero credits and no key:** start the backend with `SABHA_MOCK=1` —
a scripted council drives the entire flow offline.

**Demo from one process:** `npm run build` in `frontend/`, then just run
uvicorn — it serves the built app at `http://127.0.0.1:8000`.

### Deploy it free (bring your own key)

The public demo — **[sabha-council.onrender.com](https://sabha-council.onrender.com/)** — runs with
**no key on the server**. Visitors click the key button, paste their own Sarvam key once, and it
stays in *their* browser — it is sent along with each request and never stored or logged server-side.

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/docs/deploy-to-render)

or, with the Render Blueprint in this repo:

```bash
# fork/clone the repo, then from its folder:
# Render → New → Blueprint → point at your repo → Create
```

Everything is one Docker image (Node builds the frontend, Python serves it),
so any Docker host works the same way — Render free tier, Fly.io, a VPS:

```bash
docker build -t sabha .
docker run -p 8000:8000 sabha        # optionally: -e SARVAM_API_KEY=sk-…
```

The free tier sleeps after ~15 minutes idle; the first visitor waits ~30–60
seconds while it wakes, and `/api/health` warms it up.

### Environment (`backend/.env`)

| Variable | Default | Meaning |
|---|---|---|
| `SARVAM_API_KEY` | — | your Sarvam key — never commit it |
| `SABHA_TTS_PREFERRED` | `bulbul:v4-pro` | preferred voice engine |
| `SABHA_MOCK` | `0` | `1` = scripted offline council |
| `SABHA_DEBUG_ERRORS` | `0` | `1` = surface upstream error detail |
| `SABHA_CORS_ORIGINS` | localhost dev origins | allowed browser origins |

### Cost

Measured live during development: **≈ ₹1.5 per text-only session**, **≈ ₹6–20
fully voiced** (v4 Pro speech dominates). `GET /api/usage` returns running
totals; every call is logged to `backend/logs/usage.jsonl`.

## Checks

```bash
cd backend && .venv/bin/python scripts/smoke.py     # full live session vs :8000
cd backend && .venv/bin/python scripts/smoke.py --skip-speech   # no TTS/STT
cd frontend && npm run typecheck && npm run build
```

## Layout

```
backend/app/
  sarvam.py       Sarvam client — chat / JSON-schema / SSE, Prism, TTS, STT
  brain.py        turn planning · Prism scoring · check-in · verdict · follow-ups
  prompts.py      every prompt, as pure functions
  voices.py       voice pool · tone tags · v4-Pro chunking · audio join
  routers/api.py  HTTP + SSE surface · engine gate · speech cache
  mock.py         scripted offline council (SABHA_MOCK=1)
frontend/src/
  lib/            api client (SSE) · session store · director · audio · mic
  components/     round table · stance meter · transcript · trace drawer ·
                  persona editor · trajectory chart · check-in card
  views/          intake · assembly · intros · council · debate · verdict
```

## Notes from building it

- With reasoning enabled, 105B returns placeholder skeletons under strict JSON
  schemas; all structured calls therefore run with thinking off.
- Bulbul v4 Pro accepts ≤500 characters per request with a small tag set — the
  backend chunks scripts, tags each part with the Prism-read tone, and joins
  the audio back together.
- Prism scores the entire table in one request per turn, so the state is
  billed once — a full debate costs about a rupee of judgement.
