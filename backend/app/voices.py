"""Voice casting for the council, and Bulbul script preparation.

The voice pool is the English and English–Hindi part of the Bulbul v4 catalog,
grouped by the use-case tables in the v4 Pro docs. It deliberately contains
none of the December 2026 additions (Odia, Telugu, Kannada, Tamil, Malayalam),
which only work on Flash — so every id here works on both v4 Pro and v4 Flash
and the fallback chain can never fail on a voice mismatch.
"""
from __future__ import annotations

import io
import random
import re
import wave
from typing import Iterable

from .schemas import PersonaDraft, Voice

ARCHETYPES: dict[str, str] = {
    "warm_guide": "warm and reassuring",
    "clear_professional": "composed and precise",
    "energetic": "quick and persuasive",
    "calm_narrator": "measured and reflective",
    "assertive": "direct and challenging",
}

# voice id → short description shown on the persona card
POOL: dict[str, list[tuple[str, str]]] = {
    "warm_guide": [
        ("aparna_en_companion", "Friendly companion"),
        ("simran_en_therapist", "Gentle and reassuring"),
        ("ishita_enhi_companion", "Warm, easy Hinglish"),
        ("shubh_enhi_companion", "Easy-going Hinglish"),
        ("chandrika_en_stories", "Soft storyteller"),
        ("neha_en_latenight", "Quiet, late-night"),
    ],
    "clear_professional": [
        ("neha_en_customer", "Clear customer-care"),
        ("simran_en_customer", "Crisp customer-care"),
        ("ishita_en_customer", "Polite customer-care"),
        ("sanchita_en_insurance", "Measured, careful"),
        ("shubh_enhi_banking", "Formal, steady"),
        ("simran_enhi_banking_expressive", "Expressive, precise"),
        ("ishita_enhi_customer_expressive", "Lively customer-care"),
        ("payal_en_edtech", "Patient teacher"),
        ("shabana_en_edtech", "Clear teacher"),
        ("kalpit_en_edtech", "Steady teacher"),
    ],
    "energetic": [
        ("varun_en_ads", "Punchy, confident"),
        ("nachiket_en_ads", "Bright, upbeat"),
        ("shubh_enhi_ads", "Lively, catchy"),
        ("ashwin_en_sports", "Quick commentator"),
        ("ashwin_en_sports_energetic", "High-energy"),
        ("shubh_en_sports", "Play-by-play"),
        ("simran_en_sales", "Persuasive"),
        ("ojas_en_social", "Snappy, casual"),
    ],
    "calm_narrator": [
        ("girish_en_documentary", "Documentary narrator"),
        ("shubh_en_narration", "Calm narrator"),
        ("shubh_en_narration_gentle", "Gentle narrator"),
    ],
    "assertive": [
        ("dev_en_recovery", "Firm, no-nonsense"),
        ("simran_en_recovery", "Direct, pointed"),
        ("rustom_en_suspense", "Tense, low"),
        ("varun_en_suspense", "Dramatic, low"),
    ],
}

KNOWN_VOICES: dict[str, str] = {vid: label for pool in POOL.values() for vid, label in pool}
DEFAULT_VOICE = "simran_en_customer"

# Bulbul speaker ids start with the speaker's name, and v4's catalog voices are
# fixed-gender — so the pool can be cast to match each member's presentation.
_SPEAKER_GENDER: dict[str, str] = {
    "aparna": "female",
    "simran": "female",
    "ishita": "female",
    "chandrika": "female",
    "neha": "female",
    "sanchita": "female",
    "payal": "female",
    "shabana": "female",
    "shubh": "male",
    "kalpit": "male",
    "varun": "male",
    "nachiket": "male",
    "ashwin": "male",
    "ojas": "male",
    "girish": "male",
    "dev": "male",
    "rustom": "male",
}
VOICE_GENDER: dict[str, str] = {
    vid: gender
    for pool in POOL.values()
    for vid, _ in pool
    for gender in [_SPEAKER_GENDER.get(vid.split("_")[0], "")]
}
FEMALE_VOICES = [vid for vid, g in VOICE_GENDER.items() if g == "female"]
MALE_VOICES = [vid for vid, g in VOICE_GENDER.items() if g == "male"]

# Native voices for council speech in the user's own language. These ids were
# verified live against Bulbul (v4 Pro and Flash both accept them). Languages
# without an entry fall back to English audio; the localized text still shows
# on screen.
NATIVE_VOICE: dict[str, dict[str, str]] = {
    "hi-IN": {"male": "shubh_hi_customer", "female": "simran_hi_conversation"},
    "ta-IN": {"male": "gokul_ta_narration", "female": "gokul_ta_narration"},
}
FLASH_ONLY_LANGS: set[str] = set()


def native_voice_for(language: str, gender: str) -> str | None:
    """A Bulbul voice that natively speaks `language`, or None when we can't."""
    entry = NATIVE_VOICE.get(language)
    if not entry:
        return None
    return entry.get((gender or "female").lower()) or entry.get("female") or next(iter(entry.values()))


def known_or_default(voice_id: str) -> str:
    return voice_id if voice_id in KNOWN_VOICES else DEFAULT_VOICE


def _first_free(candidates: Iterable[str], taken: set[str]) -> str | None:
    return next((vid for vid in candidates if vid not in taken), None)


def assign_voices(drafts: Iterable[PersonaDraft], used: Iterable[str] = ()) -> list[Voice]:
    """One distinct voice per member, matching temperament and presentation.

    The pool order is shuffled per council, so two sessions rarely sound alike."""
    taken = {v for v in used if v in KNOWN_VOICES}
    rng = random.Random()
    order = {vid: rng.random() for vid in VOICE_GENDER}  # stable random order within this council

    def ranked(candidates: Iterable[str], taken: set[str]) -> str | None:
        free = [vid for vid in candidates if vid not in taken]
        return min(free, key=lambda vid: order[vid], default=None)

    out: list[Voice] = []
    for draft in drafts:
        archetype = draft.voice_archetype if draft.voice_archetype in POOL else "clear_professional"
        gender = (draft.gender or "").strip().lower()
        gender_pool = [vid for vid, g in VOICE_GENDER.items() if g == gender]
        # Preference: this archetype + gender, then this gender anywhere, then
        # this archetype, then anything free.
        pick = (
            ranked((vid for vid, _ in POOL[archetype] if VOICE_GENDER.get(vid) == gender), taken)
            or ranked(gender_pool, taken)
            or ranked((vid for vid, _ in POOL[archetype]), taken)
            or ranked(VOICE_GENDER, taken)
        )
        if pick is None:  # more members than voices; reuse the archetype's first
            pick = POOL[archetype][0]
        taken.add(pick)
        label = next(lbl for pool in POOL.values() for vid, lbl in pool if vid == pick)
        out.append(Voice(id=pick, label=label, archetype=archetype))
    return out


# ---------------------------------------------------------------------------
# Script preparation
# ---------------------------------------------------------------------------
# v4 Pro only knows these tags. Anything else (SSML, HTML, invented tags,
# closed sound tags) is read aloud as words, so unknown markup is stripped.
EMOTION_TAGS = {"happy", "sad", "angry", "fear", "confused", "whisper", "shout"}
PRO_CHAR_LIMIT = 500  # per request, tags included
PRO_PART_LIMIT = 440  # leaves room for the tag and punctuation


def for_speech(text: str) -> str:
    """Make model prose readable aloud: no markdown, no stage directions, spoken pauses."""
    out = re.sub(r"\*[^*\n]{1,40}\*[:\s-]*", "", text)  # *sighs*:
    out = out.replace("*", "").replace("`", "").replace("[", "").replace("]", "")
    out = re.sub(r"\s#+\s", " ", out)
    out = re.sub(r"</?[A-Za-z]{1,12}>", "", out)  # tags the model invented
    out = out.replace("—", ", ").replace("–", ", ")
    out = re.sub(r"[“”„‟″]", '"', out)
    out = re.sub(r"[‘’‛′]", "'", out)
    out = re.sub(r"\s{2,}", " ", out)
    return out.strip().strip('"').strip()


def sentences(text: str) -> list[str]:
    parts = re.split(r"(?<=[.!?…])\s+(?=[\"'“‘A-Z0-9])", text)
    return [p.strip() for p in parts if p and p.strip()]


def _hard_wrap(sentence: str, limit: int) -> list[str]:
    out, line = [], ""
    for word in sentence.split():
        if line and len(line) + len(word) + 1 > limit:
            out.append(line)
            line = word
        else:
            line = f"{line} {word}".strip()
    if line:
        out.append(line)
    return out


def split_for_pro(text: str, limit: int = PRO_PART_LIMIT) -> list[str]:
    """Sentence-boundary parts that each fit one v4 Pro request."""
    parts: list[str] = []
    for sentence in sentences(text):
        if len(sentence) <= limit:
            parts.append(sentence)
        else:
            parts.extend(_hard_wrap(sentence, limit))
    return parts or [text[:limit]]


def pro_scripts(text: str, tone: str) -> list[str]:
    """One script per request. An emotion tag is strongest in the sentence after
    it and fades, so the documented way to sustain it across a long line is to
    repeat the tag at the start of each request."""
    tag = f"<{tone}>" if tone in EMOTION_TAGS else ""
    return [f"{tag}{part}" if tag else part for part in split_for_pro(for_speech(text))]


def flash_script(text: str) -> str:
    return for_speech(text)[:2400]


def join_wav(chunks: list[bytes]) -> bytes:
    out = io.BytesIO()
    with wave.open(io.BytesIO(chunks[0]), "rb") as first:
        params = first.getparams()
        with wave.open(out, "wb") as writer:
            writer.setparams(params)
            for chunk in chunks:
                with wave.open(io.BytesIO(chunk), "rb") as reader:
                    shape = (reader.getnchannels(), reader.getsampwidth(), reader.getframerate())
                    if shape != (params.nchannels, params.sampwidth, params.framerate):
                        raise ValueError("WAV parts do not share a format")
                    writer.writeframes(reader.readframes(reader.getnframes()))
    return out.getvalue()


def join_audio(parts: list[tuple[bytes, str]]) -> tuple[bytes, str]:
    """MP3 frames concatenate cleanly; WAV needs the headers merged."""
    if len(parts) == 1:
        return parts[0]
    kinds = {kind for _, kind in parts}
    if kinds == {"audio/wav"}:
        return join_wav([audio for audio, _ in parts]), "audio/wav"
    return b"".join(audio for audio, _ in parts), parts[0][1]
