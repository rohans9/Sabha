# Sabha (सभा) — An AI Council That Shows Its Mind Changing

Bring a hard dilemma. A council of 3–7 AI members assembles around an oval
table, introduces itself in distinct voices, argues — replying *to each other*
by name — and **visibly changes its mind**, with every shift traced to the
exact argument that caused it.

Built for the **Sarvam Year-End Hackathon — Track 5**. Everything textual runs on
**Sarvam 105B**, every judgement (stances, tones, the sentence being answered)
on **Sarvam Prism**, speech-in on **Saaras**, speech-out on **Bulbul v4 Pro**
(with automatic fallback to Bulbul Flash, then text-only).

## The differentiator: traceable change of mind

- **Blind openings.** Members write independent opening positions in parallel — nobody has heard anyone yet.
- **Speaking arcs.** Every reply names its target; Prism picks the exact sentence being answered, and a spark travels the arc on screen.
- **Live stance meter.** After *every* turn, Prism re-scores each member's probability over the options. Rings around avatars move; deltas appear as pills (`+13`, `−10`).
- **The trace.** Click any member (or any shift pill) to see their private
  priority, their condition for changing their mind, and a chronological list
  of every shift with the line that triggered it.
- **The check-in.** After round one, the least-settled member asks *you* the
  one fact the table is missing. Answer by voice (Saaras), text, or option —
  and watch the whole table re-score against your answer.
- **Honest verdicts.** Agreements vs. *still-open disagreements*, checkable
  next steps, a mind-shift trajectory chart — then push back with a
  "what if" or call on one member.

## Stack

| Layer | Choice |
|---|---|
| Backend | Python · FastAPI · httpx (SSE streaming) |
| Frontend | React 19 · TypeScript · Vite · Tailwind v4 · zustand · recharts |
| Sarvam | `sarvam-105b` (text, JSON-schema + streamed) · `sarvam-prism` (stance/tone/quote judgements) · `saaras:v4` (STT) · `bulbul:v4-pro` → `bulbul:v4-flash` (TTS chain) |

The browser owns the session: every request carries the full context, so the
backend stays stateless (just a speech cache and an engine-health memo).

## Run it

```bash
# 1. Backend
cd backend
python -m venv .venv && . .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                              # then put your key in SARVAM_API_KEY
uvicorn app.main:app --port 8000

# 2. Frontend (dev)
cd frontend
npm install
npm run dev                                       # http://localhost:5173
```

**Demo without any key:** start the backend with `SABHA_MOCK=1` — a scripted
council drives the entire flow offline, free.

**One binary demo:** `npm run build` in `frontend/`, then just run uvicorn —
it serves the built app at `http://127.0.0.1:8000`.

### Environment (`backend/.env`)

| Variable | Default | Meaning |
|---|---|---|
| `SARVAM_API_KEY` | — | Your Sarvam key (never commit it) |
| `SABHA_TTS_PREFERRED` | `bulbul:v4-pro` | Preferred voice engine |
| `SABHA_MOCK` | `0` | `1` = scripted offline council |
| `SABHA_DEBUG_ERRORS` | `0` | `1` = include upstream detail in errors |
| `SABHA_CORS_ORIGINS` | localhost:5173 | Allowed dev origins |

### Cost

Roughly **₹1.5 per text-only session**, **₹6–20 fully voiced** (v4 Pro is the
pricier part; the chain falls back to Flash automatically when Pro is slow or
rate-limited). `GET /api/usage` returns live totals, logged to
`backend/logs/usage.jsonl`.

## Tests

```bash
cd backend
.venv/bin/python scripts/smoke.py                       # full live session vs :8000
.venv/bin/python scripts/smoke.py --skip-speech          # no TTS/STT calls
cd frontend && npm run typecheck && npm run build
```

## Repo map

```
backend/
  app/
    sarvam.py     Sarvam client: chat/JSON/stream, Prism decisions, TTS, STT
    brain.py      turn planning, Prism scoring, check-in, verdict, follow-ups
    prompts.py    every prompt, as pure functions
    voices.py     Bulbul voice pool, tone tags, v4-Pro chunking, WAV join
    routers/api.py  HTTP + SSE surface, engine gate, speech cache
    mock.py       offline scripted council (SABHA_MOCK=1)
  scripts/smoke.py  end-to-end driver
frontend/
  src/lib/       api client (SSE), session store, director (choreography),
                 audio player, mic, selectors (waves/shifts/trace)
  src/components/ round table, stance meter, transcript, trace drawer,
                 persona modal, trajectory chart, check-in card
  src/views/     intake · assembly · intros · council · debate · verdict
```

## Notes

- Bulbul v4 Pro accepts ≤500 chars with a small tag set; the backend chunks
  scripts, tags each part with the Prism-read tone, and joins the audio.
- Prism scores the whole table in **one** request per turn (the state is
  billed once), including delivery tone and the answered sentence.
- 105B structured calls run with thinking disabled — with reasoning on, the
  model returns placeholder skeletons under strict JSON schemas.
