"""Offline stand-in for `brain.py`: the same functions, no Sarvam calls, no credits.

Set SABHA_MOCK=1 to rehearse the UI or to demo without a network. The content
is canned and only loosely follows the dilemma — it exists to exercise the
flow end to end, not to be convincing.
"""
from __future__ import annotations

import asyncio
import hashlib
import io
import math
import random
import struct
import wave
from typing import Any, AsyncIterator

from . import prompts
from .brain import finish_roster, normalize_options, plan_next
from .schemas import (
    Answered,
    AnswerRequest,
    Checkin,
    CheckinOption,
    CheckinRequest,
    Followed,
    FollowupRequest,
    Option,
    Persona,
    PersonaDraft,
    ScoreRequest,
    Turn,
    TurnRequest,
    Verdict,
    VerdictRequest,
    Wave,
)

_TONES = ("neutral", "neutral", "confused", "happy", "sad", "angry", "shout", "whisper", "fear")

ROSTERS: list[dict[str, Any]] = [
    {
        "keys": ("japan", "tokyo", "osaka"),
        "title": "Should I settle in Japan permanently?",
        "options": [("Move for good", "Move"), ("Go for two years first", "Explore"), ("Stay in India", "Stay")],
        "personas": [
            ("Arjun", "Engineer who moved to Tokyo", "Day-to-day calm and the career ceiling abroad",
             "Proof that the language wall blocks promotion", "Hi, I'm Arjun — four Tokyo winters in, still learning what home means.", "clear_professional"),
            ("Haruka", "Tech recruiter in Tokyo", "Real hiring odds and the language ceiling",
             "An N2 certificate or an internal transfer in hand", "Hi, I'm Haruka. I read résumés all day, so I'll keep this honest.", "assertive"),
            ("Meera", "The person's mother", "Being reachable when family needs you",
             "A yearly visit plan that actually holds", "I'm Meera. I think in decades, not quarters.", "warm_guide"),
            ("Vikram", "Cross-border financial planner", "Purchasing power and portable savings",
             "A yen cushion plus assets kept in India", "Vikram here — I'll be counting the money nobody else wants to talk about.", "calm_narrator"),
            ("Kavya", "Returned expat, five years in Osaka", "Whether belonging arrives after the novelty",
             "Evidence of a real circle outside the expat bubble", "Hi, I'm Kavya. I came back, and I'd go again — with caveats.", "energetic"),
        ],
    },
    {
        "keys": (),
        "title": "Which path should you take?",
        "options": [("Go all in", "Commit"), ("Try it for a while", "Test"), ("Keep things as they are", "Hold")],
        "personas": [
            ("Nikhil", "Pragmatic planner", "Protecting your downside if this goes wrong",
             "A plan that caps the worst-case loss", "Hi, I'm Nikhil. I'll be the one asking what happens if it fails.", "clear_professional"),
            ("Divya", "Founder who took the leap", "Not living with the regret of never trying",
             "Evidence that you can return to your current path", "Hi, I'm Divya — I jumped, and I remember exactly how the edge felt.", "energetic"),
            ("Ibrahim", "Cautious family elder", "Stability for the people who depend on you",
             "A cushion that covers a year of expenses", "Hello, I'm Ibrahim. I've watched more people rebuild than celebrate.", "calm_narrator"),
            ("Tara", "Coach for people in transition", "Whether the day-to-day will actually suit you",
             "Proof from a short trial that you enjoy it", "Hi, I'm Tara. I care less about the decision than the mornings after it.", "warm_guide"),
        ],
    },
]

OPENINGS = [
    "I'll start with what I can't stop thinking about: {priority}. I lean {lean}. The upside is real, but the cost of getting this wrong is the part nobody prices in.",
    "From where I sit this comes down to {priority}. I'm leaning {lean} — not because the other paths are bad, but because they don't protect what I care about most.",
    "Let me be the one who says it plainly: {priority}. On that measure, {lean} wins for me today. Change my mind with evidence, not enthusiasm.",
    "I've seen this decision from the inside, and {priority} is what decides whether people are glad two years later. So I open at {lean}.",
]
REPLIES_HOLD = [
    "{target}, I hear you, and that point is stronger than most — but {priority} still decides it for me. I'm holding at {lean}.",
    "{target}, you're right about the upside. Where we part ways is the downside: {priority}. So I stay with {lean}.",
]
REPLIES_MOVE = [
    "{target}, that lands. You've given me the kind of evidence I said I needed, so I'm moving toward {target_lean}.",
    "{target}, I came in ready to argue and you've half convinced me. {priority} cuts both ways, and I'm shifting toward {target_lean}.",
]
REACTIONS = [
    "That answer changes the weight of things for me: {priority} now points to {lean}. {target}, I think you'll accept that.",
    "Hearing it out loud, {target}, your argument matters more than I allowed. I'm at {lean}, closer to where you stand.",
]
CHECKIN_QUESTION = "Before we go on: of {asker_priority}, what is actually true for you today — and how fixed is it?"
CHECKIN_OPTIONS = [
    "Money is tight — I need a floor I can trust",
    "Time matters more than money right now",
    "My family's needs come before my own plans",
    "Honestly, I'm still figuring that out",
]


def _rng(*parts: Any) -> random.Random:
    seed = hashlib.sha1("|".join(str(p) for p in parts).encode()).hexdigest()
    return random.Random(int(seed[:12], 16))


async def _pause(ms: int) -> None:
    await asyncio.sleep(ms / 1000)


def _first_sentence(text: str) -> str:
    return prompts.squash(text.split(". ")[0].rstrip(".") + ".", 140)


def _lean(options: list[Option], stance: dict[str, float]) -> str:
    return max(options, key=lambda o: stance.get(o.id, 0.0)).short


def _lower(text: str) -> str:
    return text[0].lower() + text[1:] if text else text


# ---------------------------------------------------------------------------
# Roster
# ---------------------------------------------------------------------------
MOCK_GENDER: dict[str, str] = {
    "Arjun": "male", "Haruka": "female", "Meera": "female", "Vikram": "male", "Kavya": "female",
    "Nikhil": "male", "Divya": "female", "Ibrahim": "male", "Tara": "female",
}


def _roster_for(dilemma: str) -> dict[str, Any]:
    text = dilemma.lower()
    roster = next((r for r in ROSTERS if any(k in text for k in r["keys"])), ROSTERS[-1])
    return roster


async def assemble(dilemma: str) -> tuple[str, list[Option], list[Persona]]:
    await _pause(2400)
    roster = _roster_for(dilemma)
    options = normalize_options([Option(id=f"o{i + 1}", label=lbl, short=short) for i, (lbl, short) in enumerate(roster["options"])])
    people = list(roster["personas"])
    # Vary the table size with the dilemma, like the live path does: 3 to all.
    count = 3 + int(hashlib.sha1(dilemma.encode()).hexdigest()[:6], 16) % max(1, len(people) - 2)
    people = people[:count]
    drafts = [
        PersonaDraft(name=n, role=r, priority=p, change_condition=c, intro=intro, gender=MOCK_GENDER.get(n, ""), voice_archetype=a)  # type: ignore[arg-type]
        for n, r, p, c, intro, a in people
    ]
    return roster["title"], options, finish_roster(drafts)


async def suggest(dilemma: str, personas: list[Persona], options: list[Option], used_voice_ids: list[str]) -> list[PersonaDraft]:
    await _pause(1400)
    pool = [
        ("Rhea", "Risk analyst who has seen failures", "The hidden costs that show up in year two", "A credible account of what failure looks like", "I'm Rhea — I study the cases that didn't work.", "female", "assertive"),
        ("Farhan", "Optimistic operator", "The upside everyone else is discounting", "A first step that costs almost nothing", "Hi, I'm Farhan. I'll defend the version of you that tries.", "male", "energetic"),
        ("Lakshmi", "Close friend who knows you best", "Whether you would actually be happy", "Honesty about what you want, not what impresses others", "I'm Lakshmi. I've known you too long to let you fool yourself.", "female", "warm_guide"),
    ]
    taken = {p.name for p in personas}
    drafts = [PersonaDraft(name=n, role=r, priority=p, change_condition=c, intro=intro, gender=g, voice_archetype=a) for n, r, p, c, intro, g, a in pool]  # type: ignore[arg-type]
    return [d for d in drafts if d.name not in taken][:3]


# ---------------------------------------------------------------------------
# Turns
# ---------------------------------------------------------------------------
def _mock_text(req: TurnRequest, speaker: Persona, target: Persona | None) -> str:
    rng = _rng(req.turn_id or len(req.turns), speaker.id, req.phase)
    lean = _lean(req.options, req.stances.get(speaker.id, {}))
    if target is None:
        return rng.choice(OPENINGS).format(priority=_lower(speaker.priority), lean=lean)
    target_lean = _lean(req.options, req.stances.get(target.id, {}))
    if req.phase == "r2":
        return rng.choice(REACTIONS).format(priority=_lower(speaker.priority), lean=lean, target=target.name)
    target_turn = next((t for t in reversed(req.turns) if t.speaker_id == target.id), None)
    quote = _first_sentence(target_turn.text) if target_turn else ""
    template = rng.choice(REPLIES_MOVE) if rng.random() < 0.4 else rng.choice(REPLIES_HOLD)
    line = template.format(target=target.name, priority=_lower(speaker.priority), lean=lean, target_lean=target_lean)
    return f'{line} You said, "{quote}"' if quote else line


async def stream_turn(req: TurnRequest) -> AsyncIterator[tuple[str, Any]]:
    await _pause(500)
    if req.speaker_id:
        speaker_id, target_id = req.speaker_id, None
    else:
        plan = plan_next(req.personas, req.turns, req.phase, req.stances)
        if plan is None:
            yield "error", {"code": "phase_complete", "message": "Everyone has already spoken in this round."}
            return
        speaker_id, target_id = plan
    speaker = next(p for p in req.personas if p.id == speaker_id)
    target = next((p for p in req.personas if p.id == target_id), None) if target_id else None
    turn_id = req.turn_id or f"t{len(req.turns) + 1}"
    yield "meta", {"turn_id": turn_id, "phase": req.phase, "speaker_id": speaker_id, "target_id": target_id}
    text = _mock_text(req, speaker, target)
    for word in text.split(" "):
        yield "delta", {"text": word + " "}
        await _pause(35)
    turn = Turn(id=turn_id, phase=req.phase, speaker_id=speaker_id, target_id=target_id, text=text)
    yield "done", {"turn": turn.model_dump(), "usage": {}}


# ---------------------------------------------------------------------------
# Scoring: a deterministic random walk so shift pills and traces still appear
# ---------------------------------------------------------------------------
_PROFILES = [(0.62, 0.25, 0.13), (0.18, 0.50, 0.32), (0.10, 0.28, 0.62), (0.30, 0.55, 0.15), (0.45, 0.35, 0.20), (0.52, 0.20, 0.28), (0.22, 0.40, 0.38)]


def _walk(req: ScoreRequest, steps: int) -> dict[str, dict[str, float]]:
    n = len(req.options)
    out: dict[str, dict[str, float]] = {}
    for i, persona in enumerate(req.personas):
        profile = list(_PROFILES[i % len(_PROFILES)][:n])
        if n == 2:
            profile = [profile[0] + 0.3, 0.7]
        total = sum(profile)
        values = [v / total for v in profile]
        for step in range(1, steps + 1):
            rng = _rng(persona.id, step)
            if rng.random() < 0.45:
                src, dst = rng.sample(range(n), 2)
                amount = rng.uniform(0.06, 0.2)
                move = min(amount, values[src] - 0.05)
                values[src] -= move
                values[dst] += move
        out[persona.id] = {o.id: round(v, 4) for o, v in zip(req.options, values)}
    return out


def score_sync(req: ScoreRequest) -> Wave:
    steps = len(req.turns)
    if req.wave_id == "answer":
        steps += 2
    tone = "neutral"
    quote = None
    after = next((t for t in req.turns if t.id == req.after_turn_id), None) if req.after_turn_id else None
    if after is not None:
        rng = _rng(after.id, after.speaker_id)
        tone = rng.choice(_TONES)
        target_turn = next((t for t in reversed(req.turns) if t.speaker_id == after.target_id and t.id != after.id), None)
        if target_turn is not None:
            quote = _first_sentence(target_turn.text)
    return Wave(id=req.wave_id, label=req.wave_label, after_turn_id=req.after_turn_id, stances=_walk(req, steps), quote=quote, tone=tone)


async def score(req: ScoreRequest) -> Wave:
    await _pause(700)
    return score_sync(req)


async def checkin(req: CheckinRequest) -> Checkin:
    await _pause(1300)
    asker = min(req.personas, key=lambda p: max(req.stances.get(p.id, {"": 0}).values()))
    options = [CheckinOption(id=f"a{i + 1}", label=label) for i, label in enumerate(CHECKIN_OPTIONS)]
    return Checkin(asked_by=asker.id, question=CHECKIN_QUESTION.format(asker_priority=_lower(asker.priority)), options=options)


async def answer(req: AnswerRequest) -> Answered:
    await _pause(900)
    asker = next((p for p in req.personas if p.id == req.asked_by), None) or req.personas[0]
    others = [p.name for p in req.personas if p.id != asker.id]
    reply = Turn(id="ack", phase="ack", speaker_id=asker.id, text=f"Thank you — that sharpens {others[0]}'s worry and eases {others[-1]}'s.")
    wave_req = ScoreRequest(**req.model_dump(include={"dilemma", "title", "options", "personas", "answer"}), turns=[*req.turns, reply], wave_id="answer", wave_label="Your check-in", after_turn_id=reply.id)
    wave = score_sync(wave_req)
    return Answered(reply=reply, wave=Wave(**{**wave.model_dump(), "tone": "happy"}))


async def verdict(req: VerdictRequest) -> Verdict:
    await _pause(1800)
    averages = {o.id: sum(req.stances.get(p.id, {}).get(o.id, 0.0) for p in req.personas) / max(1, len(req.personas)) for o in req.options}
    top = max(req.options, key=lambda o: averages[o.id])
    ranked = sorted(req.personas, key=lambda p: max(req.stances.get(p.id, {"": 0}).values()))
    return Verdict(
        headline=f"The council leans {top.short.lower()}: test it before you commit.",
        conclusion="Across the opening views and the direct replies, the table kept returning to one theme: the downside is survivable if it is time-boxed. Your answer tilted the room toward a staged path rather than an all-or-nothing leap.",
        agreements=["A time-boxed first step keeps more doors open than a permanent leap.", "The worst case is manageable if the exit is planned before the start.", "The decision should be reviewed after a fixed date, not left open-ended."],
        disagreements=[{"between": [ranked[0].name, ranked[-1].name], "topic": "How much risk is worth it", "detail": f"{ranked[-1].name} would take the bolder path now; {ranked[0].name} wants proof from a trial first."}],
        next_steps=["Set a review date before you start.", "Write down the one fact that would change your mind.", "Cost out the exit, not just the entry."],
    )


async def followup(req: FollowupRequest) -> Followed:
    await _pause(1100)
    speaker = next((p for p in req.personas if p.id == req.persona_id), None) or req.personas[0]
    text = f"Taken honestly, that changes less than you'd hope for me — {_lower(speaker.priority)} still leads me to {_lean(req.options, req.stances.get(speaker.id, {}))}."
    turn = Turn(id=f"f{sum(1 for t in req.turns if t.phase == 'followup') + 1}", phase="followup", speaker_id=speaker.id, text=text)
    wave_req = ScoreRequest(**req.model_dump(include={"dilemma", "title", "options", "personas", "answer"}), turns=[*req.turns, turn], wave_id=req.wave_id or turn.id, wave_label="Follow-up", after_turn_id=turn.id)
    wave = score_sync(wave_req)
    return Followed(turn=turn, wave=Wave(**{**wave.model_dump(), "tone": "neutral"}))


# ---------------------------------------------------------------------------
# Speech
# ---------------------------------------------------------------------------
def tts_audio() -> tuple[bytes, str]:
    """A soft half-second chime, so playback code paths can be exercised offline."""
    rate, seconds, freq = 16000, 0.45, 523.25
    frames = bytearray()
    for i in range(int(rate * seconds)):
        fade = min(1.0, i / 800, (int(rate * seconds) - i) / 1600)
        sample = int(9000 * fade * math.sin(2 * math.pi * freq * i / rate))
        frames += struct.pack("<h", sample)
    out = io.BytesIO()
    with wave.open(out, "wb") as handle:
        handle.setnchannels(1)
        handle.setsampwidth(2)
        handle.setframerate(rate)
        handle.writeframes(bytes(frames))
    return out.getvalue(), "audio/wav"


def stt() -> str:
    return "I'm weighing whether to take the risky path or play it safe, and I can't tell which I'd regret more."


async def health() -> dict[str, dict[str, Any]]:
    ok = {"ok": True, "ms": 0, "note": "mock"}
    return {"llm": ok, "prism": ok, "tts_flash": ok, "tts_preferred": ok}


async def translate(text: str, target: str, *, source: str = "auto") -> tuple[str, str]:
    return text, "en-IN"
