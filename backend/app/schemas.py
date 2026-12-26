"""Shared data contracts. These mirror `frontend/src/lib/types.ts` exactly.

The API is stateless: the browser owns the session and sends the context it
has built so far with every request.
"""
from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field

Tone = Literal[
    "neutral", "happy", "sad", "angry", "fear", "confused", "whisper", "shout"
]
Phase = Literal["opening", "r1", "r2", "ack", "followup"]
VoiceArchetype = Literal[
    "warm_guide", "clear_professional", "energetic", "calm_narrator", "assertive"
]


class Option(BaseModel):
    """A course of action the council weighs. 2–3 per session, ordered boldest first."""

    id: str
    label: str
    short: str


class Voice(BaseModel):
    id: str
    label: str
    archetype: str


class Persona(BaseModel):
    id: str
    name: str
    role: str
    priority: str
    change_condition: str
    intro: str
    gender: str = ""  # "female" | "male" — casts the portrait and the voice
    voice: Voice
    lean_option: Optional[str] = None  # option id this member opens leaning toward


class Turn(BaseModel):
    id: str
    phase: Phase
    speaker_id: str
    target_id: Optional[str] = None
    text: str
    quote: Optional[str] = None  # the exact argument being answered (replies only)
    tone: Tone = "neutral"


class Answer(BaseModel):
    question: str
    text: str


class Context(BaseModel):
    """Everything the council knows. Sent with every debate request."""

    dilemma: str
    title: str = ""
    options: list[Option]
    personas: list[Persona]
    answer: Optional[Answer] = None


class Stances(BaseModel):
    """model: persona id → option id → probability (each inner map sums to ~1)."""

    root: dict[str, dict[str, float]] = Field(default_factory=dict)


# --------------------------------------------------------------------------
# Assembly & roster
# --------------------------------------------------------------------------
class AssembleRequest(BaseModel):
    dilemma: str = Field(min_length=12, max_length=4000)


class PersonaDraft(BaseModel):
    """A persona before the server assigns ids and a voice."""

    name: str
    role: str
    priority: str
    change_condition: str
    intro: str = ""
    gender: str = ""  # "female" | "male"
    voice_archetype: VoiceArchetype = "clear_professional"
    lean: str = ""  # "A" | "B" | "C": the option they open leaning toward


class Assembled(BaseModel):
    title: str
    options: list[Option]
    personas: list[PersonaDraft]


class SuggestRequest(BaseModel):
    dilemma: str
    title: str = ""
    options: list[Option]
    personas: list[Persona]


class Suggested(BaseModel):
    suggestions: list[PersonaDraft]


class FinalizePersonaRequest(BaseModel):
    persona: PersonaDraft
    existing_ids: list[str] = []
    used_voice_ids: list[str] = []


# --------------------------------------------------------------------------
# Debate
# --------------------------------------------------------------------------
class TurnRequest(Context):
    turns: list[Turn] = []
    phase: Phase
    speaker_id: Optional[str] = None  # omitted → the server plans the next speaker
    turn_id: Optional[str] = None  # set by the browser for parallel blind openings
    stances: dict[str, dict[str, float]] = {}
    wave_id: str = ""  # id the browser will use for the score after this turn


class ScoreRequest(Context):
    turns: list[Turn]
    wave_id: str
    wave_label: str
    after_turn_id: Optional[str] = None  # set to also resolve quote + tone for it


class Wave(BaseModel):
    """One Prism scoring pass over the whole table."""

    id: str
    label: str
    after_turn_id: Optional[str] = None
    stances: dict[str, dict[str, float]]
    quote: Optional[str] = None
    tone: Optional[Tone] = None


class CheckinRequest(Context):
    turns: list[Turn]
    stances: dict[str, dict[str, float]]


class CheckinOption(BaseModel):
    id: str
    label: str


class Checkin(BaseModel):
    asked_by: Optional[str] = None  # persona id
    question: str
    options: list[CheckinOption]


class AnswerRequest(Context):
    turns: list[Turn]
    stances: dict[str, dict[str, float]]
    asked_by: Optional[str] = None  # persona who asked; speaks the acknowledgement


class Answered(BaseModel):
    reply: Turn  # the asker acknowledges the answer
    wave: Wave  # the re-score ripple


class VerdictRequest(Context):
    turns: list[Turn]
    stances: dict[str, dict[str, float]]


class Disagreement(BaseModel):
    between: list[str] = Field(default_factory=list)  # member names; repaired if the model omits them
    topic: str
    detail: str


class Verdict(BaseModel):
    headline: str
    conclusion: str
    agreements: list[str]
    disagreements: list[Disagreement]
    next_steps: list[str]


class FollowupRequest(Context):
    turns: list[Turn]
    stances: dict[str, dict[str, float]]
    kind: Literal["whatif", "callon"]
    question: str = ""
    persona_id: Optional[str] = None  # required for "callon"
    wave_id: str = ""


class Followed(BaseModel):
    turn: Turn
    wave: Wave


# --------------------------------------------------------------------------
# Speech and language
# --------------------------------------------------------------------------
class TTSRequest(BaseModel):
    text: str = Field(min_length=1, max_length=1200)
    voice_id: str
    tone: Tone = "neutral"
    language: str = "en-IN"  # target speech language; routes to a native voice
    gender: str = ""  # "female" | "male" — picks the native voice when language != en-IN


class TranslateRequest(BaseModel):
    text: str = Field(min_length=1, max_length=4000)
    target: str = Field(min_length=5, max_length=6, default="en-IN")
    source: str = "auto"
