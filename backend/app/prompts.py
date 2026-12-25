"""Every prompt Sabha sends, as pure functions of the request models.

Two rules shape all of it. Members are referred to by name or "they", never by
an assumed pronoun. And prompts ask for short, plain, spoken-style text, because
everything a member says is also read aloud by Bulbul.
"""
from __future__ import annotations

import re

from .schemas import (
    AnswerRequest,
    CheckinRequest,
    Context,
    FollowupRequest,
    Option,
    Persona,
    Turn,
    TurnRequest,
    VerdictRequest,
)
from .voices import ARCHETYPES

LETTERS = "ABCDEFG"
MAX_TURN_WORDS = 60
MAX_TURN_CHARS = 700


def squash(text: str, limit: int) -> str:
    """Collapse whitespace and shorten to `limit`, preferring a sentence or word boundary."""
    text = re.sub(r"\s+", " ", (text or "").strip())
    if len(text) <= limit:
        return text
    cut = text[:limit]
    end = max(cut.rfind(". "), cut.rfind("! "), cut.rfind("? "))
    if end > limit * 0.5:
        return cut[: end + 1].strip()
    return cut[: cut.rfind(" ")].rstrip(",;:") + "…"


def role_phrase(role: str) -> str:
    """"Engineer in Tokyo" reads fine after a name; "The person's mother" needs a lower-case t."""
    return role[0].lower() + role[1:] if role[:4] in ("The ", "A ", "An ") else role


def clean_turn_text(raw: str, speaker_name: str) -> str:
    """What the model said, minus the decoration it sometimes adds."""
    text = (raw or "").strip()
    text = re.sub(r"^```[a-z]*\s*|\s*```$", "", text).strip()
    if speaker_name:  # both "Name:" and a vocative "Name," happen
        text = re.sub(rf"^{re.escape(speaker_name)}\s*[:,—-]\s*", "", text, flags=re.IGNORECASE).strip()
    text = re.sub(r"^(\*[^*\n]{1,30}\*[:\s-]*)+", "", text)  # *sighs*:
    text = text.replace("*", "").replace("`", "")
    text = re.sub(r"</?[A-Za-z]{1,12}>", "", text)
    if len(text) > 1 and text[0] in "\"“" and text[-1] in "\"”":
        text = text[1:-1].strip()
    text = re.sub(r"\s{2,}", " ", text).strip()
    return squash(text, MAX_TURN_CHARS)


def options_block(options: list[Option]) -> str:
    return "\n".join(f"{LETTERS[i]}) {o.label}" for i, o in enumerate(options))


def stance_line(stances: dict[str, dict[str, float]], persona_id: str, options: list[Option]) -> str:
    mine = stances.get(persona_id, {})
    return " · ".join(f"{o.short} {round(100 * mine.get(o.id, 0))}%" for o in options)


def leaning_phrase(stances: dict[str, dict[str, float]], persona_id: str, options: list[Option]) -> str:
    """A leaning in words. Members are never shown raw percentages, so they cannot quote them."""
    mine = stances.get(persona_id, {})
    if not mine or not options:
        return "not yet settled"
    ranked = sorted(options, key=lambda o: mine.get(o.id, 0.0), reverse=True)
    top = ranked[0]
    confidence = mine.get(top.id, 0.0)
    if len(ranked) > 1 and confidence - mine.get(ranked[1].id, 0.0) < 0.12:
        return f"torn between {top.short} and {ranked[1].short}"
    strength = "strongly toward" if confidence >= 0.7 else "clearly toward" if confidence >= 0.5 else "slightly toward"
    return f"{strength} {top.short}"


def roster_block(personas: list[Persona], with_conditions: bool = True) -> str:
    lines = []
    for p in personas:
        line = f"- {p.name} ({role_phrase(p.role)}) — cares most about: {p.priority}"
        if with_conditions:
            line += f"; would change their mind if: {p.change_condition}"
        lines.append(line)
    return "\n".join(lines)


def transcript_block(turns: list[Turn], personas: list[Persona], answer_text: str | None = None) -> str:
    names = {p.id: p.name for p in personas}
    lines: list[str] = []
    answer_written = False
    for turn in turns:
        if turn.phase == "ack" and answer_text is not None and not answer_written:
            lines.append(f"[the person's answer] {answer_text}")
            answer_written = True
        who = names.get(turn.speaker_id, turn.speaker_id)
        target = f" → {names.get(turn.target_id, turn.target_id)}" if turn.target_id else ""
        kind = {"opening": "opening", "ack": "to the person, after their answer", "followup": "follow-up"}.get(turn.phase, "reply")
        lines.append(f"[{len(lines) + 1}] {who}{target} ({kind}): {turn.text}")
    if answer_text is not None and not answer_written:
        lines.append(f"[the person's answer] {answer_text}")
    return "\n".join(lines) if lines else "(nothing has been said yet)"


# ---------------------------------------------------------------------------
# Assembly
# ---------------------------------------------------------------------------
ASSEMBLY_SYSTEM = (
    "You design deliberation councils for Sabha, an app that helps someone think "
    "through a hard decision by watching a small round table of fictional people "
    "debate it. You output only JSON that matches the schema you are given — no "
    "prose, no markdown."
)


def archetype_menu() -> str:
    return "; ".join(f'"{k}" ({v})' for k, v in ARCHETYPES.items())


def assembly_user(dilemma: str) -> str:
    return f"""The person's dilemma:
\"\"\"{dilemma.strip()}\"\"\"

Design the council for this exact dilemma.

title — the dilemma restated as one short question, at most 12 words.

options — the 2 or 3 mutually exclusive courses of action on the table, ordered from the boldest change to the safest path. `label` is 2–4 words a person would actually say ("Move permanently", "Explore first for 2 years"). `short` is ONE word for meters ("Move", "Explore", "Stay"). Use the ids "o1", "o2", "o3" in order. When there are three, the middle one must be the staged or hedged path.

personas — between 3 and 7 fictional members. Choose the table size from THIS dilemma: an intimate, personal dilemma suits 3 or 4 members; a tangled, many-sided dilemma earns 6 or 7. Never default to 5 out of habit. Their priorities must genuinely conflict, so they disagree with each other for real reasons.
- Build the table from people who have a real stake in, or direct experience with, THIS kind of decision: someone who made this choice and lived with it, someone who chose differently, a person close to the decider who would be affected, a professional who sees the consequences, and so on. Pick the ones that fit this dilemma; never unrelated professions.
- At least one member leans toward the boldest option, at least one defends the safest, and at least one favors the middle path. No two members may share the same priority.
- name: a plausible first name only. Vary the names so the table reads as diverse where that is natural.
- gender: "female" or "male" — how the person presents; used only to cast their voice and portrait, so it must fit their name.
- role: 2–6 words naming the lived experience or expertise that gives them standing ("Moved abroad, five years in").
- priority: the ONE thing they care about most here, at most 14 words.
- change_condition: a fact about the person's OWN situation that would change their mind — something the person could reveal, find out, or test ("You already speak the language at a working level"). It must be something that can be true or false for this person. Never a condition on how another country or the world would have to change.
- intro: ONE spoken sentence, in their own voice, at most 24 words. It should hint at their lens and personality without giving away their argument.
- lean: the letter of the option this member opens leaning toward — "A", "B" or "C" (see the options list). Across all members together, every option letter must be the lean of at least one member, so the table really disagrees.
- voice_archetype: how they should sound — {archetype_menu()}."""


SUGGEST_SYSTEM = ASSEMBLY_SYSTEM


def suggest_user(dilemma: str, personas: list[Persona], options: list[Option]) -> str:
    return f"""The person's dilemma:
\"\"\"{dilemma.strip()}\"\"\"

The council so far:
{roster_block(personas)}

The options on the table:
{options_block(options)}

Propose 3 MORE fictional members who would each add a perspective that is missing or under-represented at this table — a different stakeholder, a dissenting priority, or a practical constraint nobody has raised. Same fields and the same limits as a council member: role 2–5 words, priority at most 14 words, change_condition at most 16 words, intro one spoken sentence of at most 24 words. lean is the letter of the option they would open leaning toward. voice_archetype is one of: {archetype_menu()}."""


# ---------------------------------------------------------------------------
# Debate turns
# ---------------------------------------------------------------------------
def speaker_system(persona: Persona) -> str:
    return f"""You are {persona.name}, a fictional member of a council that helps someone think through a hard decision.
Who you are: {role_phrase(persona.role)}.
What you care about most in this decision: {persona.priority}.
What would change your mind: {persona.change_condition}. Keep this to yourself as your private test of the arguments; never state it as a rule.
Speak in first person, out loud, to the person and to the other members: like a real person with a stake in this — warm, direct, specific, and letting some feeling show. When answering a specific member, never open with "I hear you" or by paraphrasing what they said; address them by name and go straight into your own point. Only ever name people who are actually at this table — never invent names. Never quote numbers, percentages or probabilities for anyone's position. Plain text only — no lists, no headings, no stage directions, and no quotation marks around what you say. Never speak for anyone else and never deliver a verdict for the whole table."""


def _decision_header(req: Context) -> str:
    return f"""The decision being weighed: {req.title or req.dilemma.strip()}
{req.dilemma.strip() if req.title else ""}""".strip()


def opening_user(req: TurnRequest, persona: Persona, stance: str) -> str:
    return f"""{_decision_header(req)}

The options on the table:
{options_block(req.options)}

You are giving your OPENING view. Nobody else has spoken and you have not heard anyone — this is your independent position, so do not address anyone by name; speak to the whole table.
Your instinct right now: {stance}. Be consistent with it, in your own words.
In 2 to 4 sentences ({MAX_TURN_WORDS} words at most): say where you stand and why, grounded in what you care about, and name one concrete thing the others are likely to miss — a risk, a benefit, or a hidden cost. Let your own temperament set the register: some at this table are hopeful, some frustrated, some torn."""


def reply_user(
    req: TurnRequest,
    target: Persona,
    target_text: str,
    own_stance: str,
    target_stance: str,
) -> str:
    answer = ""
    if req.answer is not None:
        answer = f"""
The person who brought this dilemma has just answered the council's question.
Question: "{req.answer.question}"
Their answer: "{req.answer.text}"
"""
    elif req.phase == "r2":
        answer = "\nThe person chose not to answer the council's question.\n"
    task = (
        "Say what the person's answer changes, if anything, for what you care about. "
        if req.phase == "r2"
        else ""
    )
    return f"""{_decision_header(req)}

The options on the table:
{options_block(req.options)}

The people at the table:
{roster_block(req.personas, with_conditions=False)}
{answer}
What has been said so far:
{transcript_block(req.turns, req.personas, req.answer.text if req.answer else None)}

You are now answering {target.name} ({role_phrase(target.role)}). Their latest argument:
"{target_text}"

Where people stand right now — {target.name}: {target_stance}. You: {own_stance}.
Address {target.name} by name and take on the part of their argument that matters most to you. {task}If what they said genuinely passes your own private test for changing your mind, say so plainly and move; if it does not, say why you still see it the way you do. Close by saying plainly which option you lean toward right now.
2 to 4 sentences, {MAX_TURN_WORDS} words at most."""


# ---------------------------------------------------------------------------
# Check-in
# ---------------------------------------------------------------------------
def checkin_system(asker: Persona) -> str:
    return f"""You write for {asker.name}, a fictional member of a council that helps someone think through a hard decision. {asker.name} is a {role_phrase(asker.role)} who cares most about: {asker.priority}. You output only JSON that matches the schema you are given."""


def checkin_user(req: CheckinRequest, asker: Persona) -> str:
    leanings = "\n".join(
        f"- {p.name} now leans: {stance_line(req.stances, p.id, req.options)}" for p in req.personas
    )
    return f"""{_decision_header(req)}

The options on the table:
{options_block(req.options)}

The members, what would change their minds, and where they stand right now:
{roster_block(req.personas)}
{leanings}

What has been said so far:
{transcript_block(req.turns, req.personas)}

The person who brought the dilemma is sitting at the table and can now answer ONE question.
Work out the missing fact — or the two most important missing facts — about the person's situation that would most move the members' positions. Look at their change conditions.

Writing as {asker.name}, in {asker.name}'s own voice:
- question: one natural, conversational question addressed directly to "you" (the person), at most 35 words. Do not answer it yourself.
- options: 3 or 4 short, realistic answers the person might give, each at most 14 words, written in the person's own voice ("My Japanese is around N5"). Make them genuinely different situations, and make one of them an honest "I'm not sure yet" style answer."""


def ack_user(req: AnswerRequest, asker: Persona) -> str:
    assert req.answer is not None
    return f"""You are {asker.name}, {role_phrase(asker.role)}. You just asked the person at the table:
"{req.answer.question}"

They answered:
"{req.answer.text}"

The members and what would change their minds:
{roster_block(req.personas)}

Acknowledge their answer in 1 or 2 conversational sentences (45 words at most), in your own voice. Say whose concern this sharpens and whose it eases — name the members. Do not summarise the debate and do not give a verdict."""


# ---------------------------------------------------------------------------
# Verdict
# ---------------------------------------------------------------------------
VERDICT_SYSTEM = (
    "You are the convener of a council that helps someone think through a hard "
    "decision. The debate is over and you write its closing. You never smooth a "
    "disagreement over to sound tidy. You output only JSON that matches the "
    "schema you are given."
)


def verdict_user(req: VerdictRequest) -> str:
    per_member = "\n".join(f"- {p.name} — {stance_line(req.stances, p.id, req.options)}" for p in req.personas)
    average: list[str] = []
    for option in req.options:
        values = [req.stances.get(p.id, {}).get(option.id, 0.0) for p in req.personas]
        average.append(f"{option.short} {round(100 * sum(values) / max(1, len(values)))}%")
    answer = f'"{req.answer.text}"' if req.answer else "(the person chose not to answer)"
    return f"""The debate was about:
{_decision_header(req)}

The options on the table:
{options_block(req.options)}

The members and what they care about:
{roster_block(req.personas)}

Final stance estimates after the whole debate (probabilities):
{per_member}
Council average — {" · ".join(average)}

The person's answer to the council's question: {answer}

The full transcript:
{transcript_block(req.turns, req.personas, req.answer.text if req.answer else None)}

Write the council's closing, speaking directly to the person who brought the dilemma: say "you", never "the respondent", "the user" or "the decision-maker". Follow the final estimates: the headline must state the leading option on average, in plain language — never a vague "it depends".
- headline: one sentence, at most 14 words.
- conclusion: 2 or 3 sentences (at most 90 words) explaining the leaning, naming the strongest arguments that brought the table here and how the person's answer weighed.
- agreements: 2 to 4 short statements (at most 18 words each) that every member would sign. Only points that were actually made.
- disagreements: 1 to 3 questions the council did NOT resolve. For each: "between" is two or more member names spelled exactly as above, "topic" is 2–5 words, "detail" is one sentence (at most 30 words) stating both sides fairly. Do not resolve them.
- next_steps: 3 to 5 concrete, checkable actions for the person (at most 16 words each). Tie each to a stated change condition or to an open disagreement."""


# ---------------------------------------------------------------------------
# Follow-ups
# ---------------------------------------------------------------------------
def followup_system(persona: Persona | None) -> str:
    if persona is not None:
        return speaker_system(persona)
    return (
        "You write for the members of a council that helps someone think through a "
        "hard decision. You output only JSON that matches the schema you are given."
    )


def followup_user(req: FollowupRequest, speaker: Persona | None) -> str:
    header = f"""{_decision_header(req)}

The options on the table:
{options_block(req.options)}
"""
    transcript = f"""
What has been said so far:
{transcript_block(req.turns, req.personas, req.answer.text if req.answer else None)}
"""
    if req.kind == "callon" and speaker is not None:
        prompt = req.question.strip() or "What would you add — and where do you stand now?"
        return f"""{header}{transcript}
The person at the table turns to you, {speaker.name}, and says:
"{prompt}"

Answer in at most 65 words, in your own voice. Say plainly whether this changes where you stand — and to which option — given your condition for changing your mind."""
    assert req.question
    return f"""{header}

The people at the table:
{roster_block(req.personas)}
{transcript}
The person at the table asks the council a "what if":
"{req.question.strip()}"

Decide which single member this question touches most directly, then answer as that member in their own voice. "speaker" is that member's name exactly as listed above; "text" is their answer, at most 65 words, saying plainly whether the "what if" changes where they stand — and to which option."""
