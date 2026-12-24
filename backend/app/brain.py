"""The debate brain: planning, validation, and the Sarvam calls behind each endpoint.

Division of labour between the two Sarvam models is deliberate. 105B writes
every word a member says, as plain streamed text. Prism makes every structured
judgement — where each member stands, which argument a reply is answering, and
how the line should be delivered — as calibrated probabilities, so there is no
generated text to parse for anything the UI depends on.

`mock.py` mirrors this module's public functions exactly, so the router can
swap the two with a single flag.
"""
from __future__ import annotations

import re
from typing import Any, AsyncIterator, Callable

from pydantic import BaseModel, ValidationError

from . import prompts, sarvam, voices
from .schemas import (
    Answered,
    AnswerRequest,
    Assembled,
    Checkin,
    CheckinOption,
    CheckinRequest,
    Disagreement,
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
from .voices import ARCHETYPES

TONES = ("neutral", "happy", "sad", "angry", "fear", "confused", "whisper", "shout")
TONE_CRITERIA = {
    "neutral": "Even and matter-of-fact; nothing is felt strongly",
    "happy": "Pleased, relieved, hopeful, or warmly encouraging",
    "sad": "Heavy-hearted: longing, disappointment, or a reluctant goodbye",
    "angry": "Frustrated, irritated, or confronting someone",
    "fear": "Worried, alarmed, or warning about a real danger",
    "confused": "Genuinely unsure, puzzled, or torn between options",
    "whisper": "Quiet and intimate, as if meant for the person alone",
    "shout": "Raised voice: urgent, forceful, insisting",
}


# ---------------------------------------------------------------------------
# Structured-output plumbing
# ---------------------------------------------------------------------------
def _obj(properties: dict[str, Any], required: list[str] | None = None) -> dict[str, Any]:
    return {
        "type": "object",
        "additionalProperties": False,
        "properties": properties,
        "required": required or list(properties),
    }


_PERSONA_ITEM = _obj(
    {
        "name": {"type": "string"},
        "role": {"type": "string"},
        "priority": {"type": "string"},
        "change_condition": {"type": "string"},
        "intro": {"type": "string"},
        "voice_archetype": {"type": "string", "enum": list(ARCHETYPES)},
        "lean": {"type": "string", "enum": ["A", "B", "C"]},
    }
)
_OPTION_ITEM = _obj({"id": {"type": "string"}, "label": {"type": "string"}, "short": {"type": "string"}})

ASSEMBLY_SCHEMA = _obj(
    {
        "title": {"type": "string"},
        "options": {"type": "array", "items": _OPTION_ITEM},
        "personas": {"type": "array", "items": _PERSONA_ITEM},
    }
)
SUGGEST_SCHEMA = _obj({"suggestions": {"type": "array", "items": _PERSONA_ITEM}})
CHECKIN_SCHEMA = _obj(
    {
        "question": {"type": "string"},
        "options": {"type": "array", "items": _obj({"label": {"type": "string"}})},
    }
)
ACK_SCHEMA = _obj({"text": {"type": "string"}})
FOLLOWUP_SCHEMA = _obj({"speaker": {"type": "string"}, "text": {"type": "string"}})
VERDICT_SCHEMA = _obj(
    {
        "headline": {"type": "string"},
        "conclusion": {"type": "string"},
        "agreements": {"type": "array", "items": {"type": "string"}},
        "disagreements": {
            "type": "array",
            "items": _obj(
                {
                    "between": {"type": "array", "items": {"type": "string"}},
                    "topic": {"type": "string"},
                    "detail": {"type": "string"},
                }
            ),
        },
        "next_steps": {"type": "array", "items": {"type": "string"}},
    }
)


class _Label(BaseModel):
    label: str


class CheckinDraft(BaseModel):
    question: str
    options: list[_Label]


def _is_placeholder(text: str, min_letters: int = 3) -> bool:
    return sum(ch.isalpha() for ch in text) < min_letters


def _short_error(exc: Exception) -> str:
    if isinstance(exc, ValidationError):
        return "; ".join(f"{'.'.join(str(p) for p in e['loc'])}: {e['msg']}" for e in exc.errors())[:300]
    return str(exc)[:300]


async def _structured(
    system: str,
    user: str,
    schema: dict[str, Any],
    name: str,
    validate: Callable[[dict[str, Any]], Any],
    *,
    temperature: float = 0.4,
    max_tokens: int = 4000,
    reasoning: str = "none",
) -> Any:
    """One strict-schema call, plus one repair attempt that shows the model its mistake.

    Thinking stays off: with it on, schema-constrained output collapses into
    "..." placeholders here (reproduced on every attempt)."""
    retry_with = ""
    for _ in range(2):
        if retry_with:
            user = (
                f"{user}\n\nYour previous reply was invalid: {retry_with}\n"
                "Return the corrected JSON object only, matching the same schema."
            )
        data = await sarvam.chat_json_object(
            system, user, schema=schema, name=name, temperature=temperature, max_tokens=max_tokens, reasoning=reasoning
        )
        try:
            return validate(data)
        except (ValidationError, ValueError, KeyError, TypeError) as exc:
            retry_with = _short_error(exc)
    raise sarvam.SarvamError(
        "llm", 502, "invalid_model_output", f"Sarvam-105B returned unusable {name} output twice: {retry_with}"
    )


# ---------------------------------------------------------------------------
# Roster
# ---------------------------------------------------------------------------
def _lower_first(label: str) -> str:
    # Leave acronyms alone ("IIT Delhi"), lowercase ordinary words ("Move permanently").
    return label[0].lower() + label[1:] if len(label) > 1 and label[1].islower() else label


def _unique_short(short: str, label: str, taken: set[str]) -> str:
    words = [w.strip(",.()") for w in re.split(r"\s+", label) if len(w.strip(",.()")) > 2]
    short = short if short and " " not in short else (words[0] if words else label)
    short = short[:14]
    if short.lower() in taken:
        short = f"{short[:11]}{len(taken) + 1}"
    taken.add(short.lower())
    return short


def normalize_options(raw: list[Option]) -> list[Option]:
    taken: set[str] = set()
    out: list[Option] = []
    for i, option in enumerate(raw[:3]):
        label = prompts.squash(option.label, 40) or f"Option {i + 1}"
        out.append(Option(id=f"o{i + 1}", label=label, short=_unique_short(prompts.squash(option.short, 20), label, taken)))
    return out


def finish_roster(
    drafts: list[PersonaDraft],
    start_index: int = 1,
    used_voice_ids: list[str] | None = None,
    options: list[Option] | None = None,
) -> list[Persona]:
    """Turn model drafts into seated members: clamped fields, stable ids, a voice each."""
    assigned = voices.assign_voices(drafts, used_voice_ids or [])
    out: list[Persona] = []
    for i, (draft, voice) in enumerate(zip(drafts, assigned), start=start_index):
        letter = draft.lean.strip().upper()[:1]
        lean_option = options["ABC".index(letter)].id if options and letter in "ABC"[: len(options)] else None
        name = prompts.squash(draft.name, 24) or f"Member {i}"
        role = prompts.squash(draft.role, 48) or "A thoughtful friend"
        intro = prompts.squash(draft.intro, 200) or f"Hi, I'm {name}. I'll be bringing the {role.lower()} view to the table."
        out.append(
            Persona(
                id=f"p{i}",
                name=name,
                role=role,
                priority=prompts.squash(draft.priority, 120) or "Helping you decide well",
                change_condition=prompts.squash(draft.change_condition, 140)
                or "A clear plan that protects what matters most",
                intro=intro,
                voice=voice,
                lean_option=lean_option,
            )
        )
    return out


def _covers_every_option(drafts: list[PersonaDraft], option_count: int) -> bool:
    leans = {d.lean.strip().upper()[:1] for d in drafts}
    return all(letter in leans for letter in "ABC"[:option_count])


async def assemble(dilemma: str) -> tuple[str, list[Option], list[Persona]]:
    attempts = {"n": 0}

    def validate(data: dict[str, Any]) -> Assembled:
        attempts["n"] += 1
        parsed = Assembled.model_validate(data)
        if not 2 <= len(parsed.options) <= 3:
            raise ValueError("options must contain 2 or 3 entries")
        count = len(parsed.personas)
        if count < 3 or count > 7:
            raise ValueError(f"personas must contain between 3 and 7 entries (got {count})")
        if count < 4 and attempts["n"] == 1:  # ask once for a fuller table, then accept it
            raise ValueError(f"you returned only {count} personas; return exactly 5 (4 is acceptable)")
        if count >= len(parsed.options) and not _covers_every_option(parsed.personas, len(parsed.options)) and attempts["n"] == 1:
            raise ValueError("every option letter (A, B, C as applicable) must be the lean of at least one persona")
        if _is_placeholder(parsed.title, 4) or any(_is_placeholder(o.label) for o in parsed.options):
            raise ValueError("title and every option label must be written out in full, not as placeholders like '...'")
        if any(_is_placeholder(p.name, 2) or _is_placeholder(p.priority, 4) for p in parsed.personas):
            raise ValueError("every persona needs a real name and priority written in full, not placeholders like '...'")
        return parsed

    parsed = await _structured(
        prompts.ASSEMBLY_SYSTEM,
        prompts.assembly_user(dilemma),
        ASSEMBLY_SCHEMA,
        "council",
        validate,
        temperature=0.6,
        max_tokens=4500,
    )
    options = normalize_options(parsed.options)
    personas = finish_roster(parsed.personas[:7], options=options)
    return prompts.squash(parsed.title, 120) or "Your decision", options, personas


async def suggest(dilemma: str, personas: list[Persona], used_voice_ids: list[str]) -> list[PersonaDraft]:
    def validate(data: dict[str, Any]) -> list[PersonaDraft]:
        parsed = [PersonaDraft.model_validate(item) for item in data.get("suggestions", [])]
        if not parsed:
            raise ValueError("suggestions must not be empty")
        return parsed[:3]

    drafts = await _structured(
        prompts.SUGGEST_SYSTEM,
        prompts.suggest_user(dilemma, personas),
        SUGGEST_SCHEMA,
        "suggest",
        validate,
        temperature=0.7,
        max_tokens=3000,
    )
    return [
        PersonaDraft(
            name=prompts.squash(d.name, 24) or f"Member {i}",
            role=prompts.squash(d.role, 48) or "A thoughtful friend",
            priority=prompts.squash(d.priority, 120),
            change_condition=prompts.squash(d.change_condition, 140),
            intro=prompts.squash(d.intro, 200),
            voice_archetype=d.voice_archetype,
        )
        for i, d in enumerate(drafts, start=1)
    ]


# ---------------------------------------------------------------------------
# Turn planning
# ---------------------------------------------------------------------------
def _distance(a: dict[str, float], b: dict[str, float]) -> float:
    keys = set(a) | set(b)
    if not keys:
        return 0.0
    even = 1 / len(keys)
    return sum(abs(a.get(k, even) - b.get(k, even)) for k in keys)


def plan_next(
    personas: list[Persona],
    turns: list[Turn],
    phase: str,
    stances: dict[str, dict[str, float]],
) -> tuple[str, str | None] | None:
    """Who speaks next in `phase`, and whose argument they answer.

    Round 1 runs back around the table from the last opener and targets the
    member furthest from the speaker. Round 2 answers whoever challenged you,
    falling back to the furthest member again.
    """
    ids = [p.id for p in personas]
    in_phase = [t for t in turns if t.phase == phase]
    if len(in_phase) >= len(ids):
        return None
    spoken = {t.speaker_id for t in in_phase}
    order = list(reversed(ids)) if phase == "r1" else ids
    speaker = next(pid for pid in order if pid not in spoken)

    addressed = {t.target_id for t in in_phase if t.speaker_id == speaker}
    opponents = [pid for pid in ids if pid != speaker and pid not in addressed] or [
        pid for pid in ids if pid != speaker
    ]
    last_spoke = {t.speaker_id: i for i, t in enumerate(turns)}
    target = opponents[0]
    if phase == "r2":
        challengers = [t.speaker_id for t in reversed(turns) if t.phase == "r1" and t.target_id == speaker]
        target = next((c for c in challengers if c in opponents), target)
    else:
        target = max(opponents, key=lambda pid: (round(_distance(stances.get(speaker, {}), stances.get(pid, {})), 3), last_spoke.get(pid, -1)))
    return speaker, target


def _latest_by(turns: list[Turn], persona_id: str | None, before: str | None = None) -> Turn | None:
    if not persona_id:
        return None
    seen: list[Turn] = []
    for turn in turns:
        if turn.id == before:
            break
        if turn.speaker_id == persona_id:
            seen.append(turn)
    return seen[-1] if seen else None


async def stream_turn(req: TurnRequest) -> AsyncIterator[tuple[str, Any]]:
    if req.speaker_id:
        speaker_id, target_id = req.speaker_id, None
    else:
        plan = plan_next(req.personas, req.turns, req.phase, req.stances)
        if plan is None:
            yield "error", {"code": "phase_complete", "message": "Everyone has already spoken in this round."}
            return
        speaker_id, target_id = plan
    speaker = next((p for p in req.personas if p.id == speaker_id), None)
    target = next((p for p in req.personas if p.id == target_id), None) if target_id else None
    if speaker is None or (target_id and target is None):
        yield "error", {"code": "unknown_speaker", "message": "That member is not at the table."}
        return

    turn_id = req.turn_id or f"t{len(req.turns) + 1}"
    yield "meta", {"turn_id": turn_id, "phase": req.phase, "speaker_id": speaker_id, "target_id": target_id}

    own_stance = prompts.leaning_phrase(req.stances, speaker.id, req.options)
    if target is None:
        system = prompts.speaker_system(speaker)
        user = prompts.opening_user(req, speaker, own_stance)
    else:
        target_turn = _latest_by(req.turns, target.id)
        system = prompts.speaker_system(speaker)
        user = prompts.reply_user(
            req,
            target,
            target_turn.text if target_turn else "(they have not spoken yet)",
            own_stance,
            prompts.leaning_phrase(req.stances, target.id, req.options),
        )

    pieces: list[str] = []
    stats: dict[str, Any] = {}
    finish = "stop"
    async for event, payload in sarvam.chat_stream(system, user):
        if event == "delta":
            pieces.append(payload)
            yield "delta", {"text": payload}
        elif event == "usage":
            stats = payload
        else:
            finish = payload
    text = prompts.clean_turn_text("".join(pieces), speaker.name)
    if finish == "length":  # ran out of budget → keep only whole sentences
        text = trim_to_sentence(text)
    if not text:
        yield "error", {"code": "empty_turn", "message": f"{speaker.name} had nothing to say. Try again."}
        return
    turn = Turn(id=turn_id, phase=req.phase, speaker_id=speaker_id, target_id=target_id, text=text)
    yield "done", {"turn": turn.model_dump(), "usage": stats}


def trim_to_sentence(text: str, minimum: int = 60) -> str:
    cut = max(text.rfind(". "), text.rfind("! "), text.rfind("? "))
    return text[: cut + 1].strip() if cut >= minimum else text


# ---------------------------------------------------------------------------
# Prism scoring waves
# ---------------------------------------------------------------------------
def _stance_question(persona: Persona, options: list[Option], has_transcript: bool) -> dict[str, Any]:
    name = persona.name
    if has_transcript:
        ask = (
            f"Which option does {name} currently favor for the person? Judge from {name}'s own statements in the "
            f"transcript (later ones outweigh earlier ones), what {name} cares about, and what would change their mind. "
            f"{name}'s position should move when they concede a point, and also when an argument against their position "
            f"is made and left unanswered; it should hold when they answer their critics. Weigh the person's own "
            f"answer (if any) against what would change {name}'s mind."
        )
    else:
        ask = (
            f"Before any debate, which option does {name} favor for the person? Judge from {name}'s role, priority, "
            f"what would change their mind, and the option they open leaning toward."
        )
    criteria = {o.id: f"{name} is convinced the person should {_lower_first(o.label)}" for o in options}
    return {"type": "choice", "instructions": {"persona_id": persona.id, "ask": ask}, "criteria": criteria}


def _tone_question(turn: Turn, speaker: Persona) -> dict[str, Any]:
    return {
        "type": "choice",
        "instructions": {
            "speaker": speaker.name,
            "line": prompts.squash(turn.text, 400),
            "ask": (
                f"How does {speaker.name} feel as they say this line? Choose the emotion underneath the words, "
                "not the surface politeness. Reserve fear for real alarm or danger; mild concern is not fear. "
                "Pick neutral only if the line is truly unemotional."
            ),
        },
        "criteria": TONE_CRITERIA,
    }


def _quote_question(reply: Turn, speaker: Persona, target: Persona, target_turn: Turn) -> dict[str, Any] | None:
    parts = [p for p in voices.sentences(voices.for_speech(target_turn.text)) if len(p) > 8][:8]
    if len(parts) < 2:
        return None
    return {
        "type": "choice",
        "instructions": {
            "reply": prompts.squash(reply.text, 500),
            "ask": f"Which sentence from {target.name}'s argument is {speaker.name} mainly answering?",
        },
        "criteria": {f"s{i + 1}": part for i, part in enumerate(parts)},
    }


def _state(req: Any, turns: list[Turn]) -> dict[str, Any]:
    names = {p.id: p.name for p in req.personas}
    transcript = []
    for i, turn in enumerate(turns):
        item: dict[str, Any] = {
            "n": i + 1,
            "phase": turn.phase,
            "speaker": names.get(turn.speaker_id, turn.speaker_id),
            "text": turn.text,
        }
        if turn.target_id:
            item["replying_to"] = names.get(turn.target_id, turn.target_id)
        if turn.quote:
            item["answering"] = turn.quote
        transcript.append(item)
    return {
        "decision": {
            "title": req.title or req.dilemma.strip(),
            "dilemma": req.dilemma.strip(),
            "options": [{"id": o.id, "label": o.label} for o in req.options],
        },
        "council": [
            {
                "id": p.id,
                "name": p.name,
                "role": p.role,
                "priority": p.priority,
                "change_condition": p.change_condition,
                "opens_leaning_toward": next((o.label for o in req.options if o.id == p.lean_option), None),
            }
            for p in req.personas
        ],
        "user_answer": req.answer.text if req.answer else None,
        "transcript": transcript,
    }


def _normalize(probs: dict[str, float] | None, option_ids: list[str]) -> dict[str, float]:
    clean = {oid: max(0.0, float((probs or {}).get(oid, 0.0))) for oid in option_ids}
    total = sum(clean.values())
    if total <= 0:
        return {oid: round(1 / len(option_ids), 4) for oid in option_ids}
    return {oid: round(v / total, 4) for oid, v in clean.items()}


async def score(req: ScoreRequest) -> Wave:
    """One Prism request scores the whole table (the state is billed once)."""
    after = next((t for t in req.turns if t.id == req.after_turn_id), None) if req.after_turn_id else None
    questions: dict[str, Any] = {
        f"stance_{p.id}": _stance_question(p, req.options, has_transcript=bool(req.turns)) for p in req.personas
    }
    if after is not None:
        speaker = next((p for p in req.personas if p.id == after.speaker_id), None)
        if speaker is not None:
            questions["tone"] = _tone_question(after, speaker)
            target = next((p for p in req.personas if p.id == after.target_id), None) if after.target_id else None
            target_turn = _latest_by(req.turns, after.target_id, before=after.id)
            if target is not None and target_turn is not None:
                quote_q = _quote_question(after, speaker, target, target_turn)
                if quote_q:
                    questions["quote"] = quote_q

    answers, _ = await sarvam.decisions(_state(req, req.turns), questions)
    option_ids = [o.id for o in req.options]
    stances = {p.id: _normalize((answers.get(f"stance_{p.id}") or {}).get("probabilities"), option_ids) for p in req.personas}

    tone: str = "neutral"
    quote: str | None = None
    if after is not None:
        picked = (answers.get("tone") or {}).get("choice")
        tone = picked if picked in TONES else "neutral"
        if "quote" in questions:
            index = str((answers.get("quote") or {}).get("choice", ""))[1:]
            parts = list(questions["quote"]["criteria"].values())
            if index.isdigit() and 1 <= int(index) <= len(parts):
                quote = parts[int(index) - 1]
            elif parts:
                quote = parts[0]
    return Wave(
        id=req.wave_id,
        label=req.wave_label,
        after_turn_id=req.after_turn_id,
        stances=stances,
        quote=quote,
        tone=tone,
    )


# ---------------------------------------------------------------------------
# Check-in, verdict, follow-ups
# ---------------------------------------------------------------------------
def _top_probability(stances: dict[str, dict[str, float]], persona_id: str) -> float:
    return max(stances.get(persona_id, {}).values(), default=0.0)


async def checkin(req: CheckinRequest) -> Checkin:
    # The member whose position is least settled is the one who most needs the missing fact.
    asker = min(req.personas, key=lambda p: _top_probability(req.stances, p.id))

    def validate(data: dict[str, Any]) -> CheckinDraft:
        parsed = CheckinDraft.model_validate(data)
        if len(parsed.options) < 2:
            raise ValueError("options must contain at least 2 answers")
        if len(parsed.question) < 12 or sum(c.isalpha() for c in parsed.question) < 10:
            raise ValueError("question is too short or a placeholder; write the real question")
        if any(sum(c.isalpha() for c in o.label) < 4 for o in parsed.options):
            raise ValueError("every option must be a real answer written out in full, not a placeholder like 'A) ...'")
        return parsed

    draft = await _structured(
        prompts.checkin_system(asker),
        prompts.checkin_user(req, asker),
        CHECKIN_SCHEMA,
        "checkin",
        validate,
        temperature=0.6,
        max_tokens=3000,
    )
    options = [CheckinOption(id=f"a{i + 1}", label=prompts.squash(o.label, 90)) for i, o in enumerate(draft.options[:4])]
    return Checkin(asked_by=asker.id, question=prompts.squash(draft.question, 320), options=options)


async def answer(req: AnswerRequest) -> Answered:
    asker = next((p for p in req.personas if p.id == req.asked_by), None) or req.personas[0]
    draft = await sarvam.chat_json_object(
        prompts.speaker_system(asker),
        prompts.ack_user(req, asker),
        schema=ACK_SCHEMA,
        name="ack",
        temperature=0.8,
        max_tokens=900,
        reasoning="none",
    )
    text = prompts.clean_turn_text(str(draft.get("text", "")), asker.name)
    reply = Turn(id="ack", phase="ack", speaker_id=asker.id, text=text or "Thank you — that helps.")
    wave = await score(
        ScoreRequest(
            **req.model_dump(include={"dilemma", "title", "options", "personas", "answer"}),
            turns=[*req.turns, reply],
            wave_id="answer",
            wave_label="Your check-in",
            after_turn_id=reply.id,
        )
    )
    return Answered(reply=reply, wave=wave)


def _most_opposed(personas: list[Persona], stances: dict[str, dict[str, float]], n: int = 2) -> list[str]:
    ranked = sorted(personas, key=lambda p: _top_probability(stances, p.id))
    return [p.name for p in (ranked[:n] if len(ranked) >= n else personas)]


async def verdict(req: VerdictRequest) -> Verdict:
    names = {p.name.lower(): p.name for p in req.personas}

    def real_name(raw: str) -> str | None:
        key = prompts.squash(raw, 40).lower()
        if key in names:
            return names[key]
        partial = [n for k, n in names.items() if k.startswith(key) or key.startswith(k)] if key else []
        return partial[0] if len(partial) == 1 else None

    def validate(data: dict[str, Any]) -> Verdict:
        parsed = Verdict.model_validate(data)
        fixed: list[Disagreement] = []
        for item in parsed.disagreements:
            between: list[str] = []
            for raw in item.between:
                match = real_name(raw)
                if match and match not in between:
                    between.append(match)
            if len(between) < 2:
                between = list(dict.fromkeys([*between, *_most_opposed(req.personas, req.stances)]))[:2]
            if prompts.squash(item.detail, 240):
                fixed.append(
                    Disagreement(
                        between=between,
                        topic=prompts.squash(item.topic, 40) or "The way forward",
                        detail=prompts.squash(item.detail, 240),
                    )
                )
        if not fixed:
            # Nobody named a divide. State the widest one honestly instead of inventing one.
            low = min(req.personas, key=lambda p: _top_probability(req.stances, p.id))
            far = max(
                (p for p in req.personas if p.id != low.id),
                key=lambda p: _distance(req.stances.get(low.id, {}), req.stances.get(p.id, {})),
                default=None,
            )
            if far is not None:
                fixed = [
                    Disagreement(
                        between=[low.name, far.name],
                        topic="The way forward",
                        detail=f"{low.name} leans {prompts.leaning_phrase(req.stances, low.id, req.options).replace('toward ', '')}; "
                        f"{far.name} leans {prompts.leaning_phrase(req.stances, far.id, req.options).replace('toward ', '')}, and neither gave ground.",
                    )
                ]
        if not parsed.agreements or not parsed.next_steps:
            raise ValueError("agreements and next_steps must not be empty")
        if _is_placeholder(parsed.headline, 6) or any(_is_placeholder(a, 6) for a in parsed.agreements + parsed.next_steps):
            raise ValueError("write every field out in full; placeholders like '...' are not allowed")
        return Verdict(
            headline=prompts.squash(parsed.headline, 140),
            conclusion=prompts.squash(parsed.conclusion, 700),
            agreements=[prompts.squash(a, 160) for a in parsed.agreements[:4]],
            disagreements=fixed[:3],
            next_steps=[prompts.squash(s, 160) for s in parsed.next_steps[:5]],
        )

    return await _structured(
        prompts.VERDICT_SYSTEM,
        prompts.verdict_user(req),
        VERDICT_SCHEMA,
        "verdict",
        validate,
        temperature=0.5,
        max_tokens=4500,
    )


async def followup(req: FollowupRequest) -> Followed:
    speaker: Persona | None = None
    text = ""
    if req.kind == "callon":
        speaker = next((p for p in req.personas if p.id == req.persona_id), None)
        if speaker is None:
            raise sarvam.SarvamError("llm", 400, "unknown_member", "That member is not at the table.")
    if speaker is not None:
        draft = await sarvam.chat_json_object(
            prompts.followup_system(speaker),
            prompts.followup_user(req, speaker),
            schema=ACK_SCHEMA,
            name="followup",
            temperature=0.85,
            max_tokens=900,
            reasoning="none",
        )
        text = prompts.clean_turn_text(str(draft.get("text", "")), speaker.name)
    else:
        draft = await sarvam.chat_json_object(
            prompts.followup_system(None),
            prompts.followup_user(req, None),
            schema=FOLLOWUP_SCHEMA,
            name="followup",
            temperature=0.8,
            max_tokens=900,
            reasoning="none",
        )
        wanted = str(draft.get("speaker", "")).strip().lower()
        speaker = next((p for p in req.personas if p.name.lower() == wanted), None)
        if speaker is None:  # the model picked someone who is not seated → the least settled member
            speaker = min(req.personas, key=lambda p: _top_probability(req.stances, p.id))
        text = prompts.clean_turn_text(str(draft.get("text", "")), speaker.name)
    if not text:
        raise sarvam.SarvamError("llm", 502, "empty_output", "The member had nothing to add.")

    count = sum(1 for t in req.turns if t.phase == "followup") + 1
    turn = Turn(id=f"f{count}", phase="followup", speaker_id=speaker.id, text=text)
    wave = await score(
        ScoreRequest(
            **req.model_dump(include={"dilemma", "title", "options", "personas", "answer"}),
            turns=[*req.turns, turn],
            wave_id=req.wave_id or turn.id,
            wave_label=f"Follow-up {count}",
            after_turn_id=turn.id,
        )
    )
    return Followed(turn=turn, wave=wave)
