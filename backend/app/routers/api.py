"""HTTP surface. The browser owns the session and sends its context with every
request, so nothing is stored here beyond a small speech cache and a memo of
which speech engine is currently usable.
"""
from __future__ import annotations

import asyncio
import json
import logging
import time
from collections import OrderedDict
from typing import Annotated, Any

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import Response, StreamingResponse

from .. import brain, mock, sarvam, usage, voices
from ..config import settings
from ..schemas import (
    AnswerRequest,
    AssembleRequest,
    CheckinRequest,
    FinalizePersonaRequest,
    FollowupRequest,
    ScoreRequest,
    SuggestRequest,
    TTSRequest,
    TranslateRequest,
    TurnRequest,
    VerdictRequest,
)
from ..sarvam import SarvamError

router = APIRouter(prefix="/api")
log = logging.getLogger("sabha.api")


def _impl():
    """The live brain, the offline mock, or a clear ask for the visitor's key."""
    if settings.mock:
        return mock
    if settings.has_key or sarvam.client_key():
        return brain
    raise HTTPException(
        status_code=401,
        detail="This demo runs on your own Sarvam key. Click the key button (top right), paste a key from indus.sarvam.ai, and it stays in your browser.",
    )


def public_error(exc: SarvamError) -> dict[str, str]:
    """Translate Sarvam's status codes into something a person can act on."""
    if exc.status in (401, 403):
        if sarvam.auth_is_client():
            return {"code": "key_rejected", "message": "Sarvam rejected your API key. Open the key panel (top right) and check it."}
        return {"code": "server_key_invalid", "message": "The server's Sarvam API key is missing or not valid. Check SARVAM_API_KEY in backend/.env."}
    if exc.status == 402:
        return {"code": "insufficient_credits", "message": "The Sarvam key in use is out of credits. Top up at indus.sarvam.ai/billing, then try again."}
    if exc.status == 404:
        return {"code": "model_unavailable", "message": f"Sarvam could not find the {exc.service} model: {exc.message}"}
    if exc.status == 429:
        return {"code": "busy", "message": "Sarvam is limiting how fast we can call it. Give it a moment and try again."}
    if exc.status == 504:
        return {"code": "timeout", "message": f"Sarvam {exc.service} took too long to answer. Try again."}
    if exc.status >= 500:
        return {"code": "upstream_error", "message": f"Sarvam {exc.service} is having trouble right now. Try again in a moment."}
    return {"code": exc.code or "upstream_error", "message": exc.message or "Sarvam rejected the request."}


def status_for(code: str) -> int:
    return {
        "insufficient_credits": 402,
        "server_key_invalid": 500,
        "model_unavailable": 502,
        "busy": 503,
        "timeout": 504,
        "upstream_error": 503,
    }.get(code, 502)


# ---------------------------------------------------------------------------
# Speech engine memory
# ---------------------------------------------------------------------------
class EngineGate:
    """Remembers when the preferred (slower) engine is unusable, so we stop
    paying its slow failure on every line. A 422 means the account has no
    access, which will not change while the server runs; anything else is
    treated as temporary."""

    def __init__(self) -> None:
        self._until = 0.0
        self._permanent = False
        self.reason = ""

    def available(self) -> bool:
        return not self._permanent and time.time() >= self._until

    def trip(self, exc: SarvamError | None, note: str = "") -> None:
        if exc is not None and exc.status == 422:
            self._permanent = True
            self.reason = "not enabled for this account (422)"
        else:
            self._until = time.time() + 240
            self.reason = note or (f"{exc.status} {exc.code}" if exc else "")
        self.reason = self.reason[:160]


_engine_gate = EngineGate()


def _engine_chain() -> list[str]:
    # A visitor's key has unknown access, so always offer them the preferred engine.
    preferred_ok = bool(sarvam.client_key()) or _engine_gate.available()
    chain = []
    if settings.tts_preferred != settings.tts_fallback and preferred_ok:
        chain.append(settings.tts_preferred)
    chain.append(settings.tts_fallback)
    return chain


# ---------------------------------------------------------------------------
# Health & usage
# ---------------------------------------------------------------------------
_health_cache: tuple[float, dict[str, Any]] | None = None


@router.get("/health")
async def health() -> dict[str, Any]:
    """Tiny live calls against each model, so key, credits and v4 Pro access are
    confirmed in one click. Cached for a minute so page reloads stay free;
    requests carrying a visitor's own key skip the cache so validation is honest."""
    global _health_cache
    client_key = sarvam.client_key()
    if settings.mock:
        return {"mock": True, "has_key": settings.has_key, "services": await mock.health(), "tts_preferred": "mock"}
    if not settings.has_key and not client_key:
        return {
            "mock": False,
            "has_key": False,
            "client_key": False,
            "needs_key": True,
            "services": {},
            "tts_preferred": settings.tts_preferred,
        }
    if not client_key and _health_cache and time.time() - _health_cache[0] < 60:
        return _health_cache[1]
    services = await sarvam.health()
    # The engine gate describes what the *server's* key can do; a visitor's
    # rejected key must not silence v4 Pro for everyone else.
    if not client_key:
        preferred = services["tts_preferred"]
        if not preferred["ok"]:
            not_enabled = preferred["note"].startswith("pro_not_enabled")
            _engine_gate.trip(SarvamError("tts", 422, "", "") if not_enabled else None, preferred["note"])
    result = {
        "mock": False,
        "has_key": settings.has_key,
        "client_key": bool(client_key),
        "needs_key": False,
        "services": services,
        "tts_preferred": settings.tts_preferred,
        "engine": _engine_chain()[0],
        "engine_note": _engine_gate.reason,
    }
    if not client_key:
        _health_cache = (time.time(), result)
    return result


@router.get("/usage")
async def get_usage() -> dict[str, Any]:
    return usage.totals()


# ---------------------------------------------------------------------------
# Roster
# ---------------------------------------------------------------------------
@router.post("/assemble")
async def assemble(req: AssembleRequest) -> dict[str, Any]:
    title, options, personas = await _impl().assemble(req.dilemma)
    return {
        "title": title,
        "options": [o.model_dump() for o in options],
        "personas": [p.model_dump() for p in personas],
    }


@router.post("/suggest")
async def suggest(req: SuggestRequest) -> dict[str, Any]:
    used = [p.voice.id for p in req.personas]
    drafts = await _impl().suggest(req.dilemma, req.personas, req.options, used)
    return {"suggestions": [d.model_dump() for d in drafts]}


@router.post("/persona")
async def persona(req: FinalizePersonaRequest) -> dict[str, Any]:
    """Seat a hand-written persona: give it the next free id and a voice nobody at the table is using."""
    numbers = [int(pid[1:]) for pid in req.existing_ids if pid[1:].isdigit()]
    start = max(numbers) + 1 if numbers else len(req.existing_ids) + 1
    seated = brain.finish_roster([req.persona], start_index=start, used_voice_ids=req.used_voice_ids)
    return seated[0].model_dump()


# ---------------------------------------------------------------------------
# Debate
# ---------------------------------------------------------------------------
@router.post("/turn")
async def turn(req: TurnRequest) -> StreamingResponse:
    impl = _impl()

    async def events():
        try:
            async for event, data in impl.stream_turn(req):
                yield f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"
        except SarvamError as exc:
            log.warning("turn stream failed: %s %s", exc.status, exc.code)
            yield f"event: error\ndata: {json.dumps(public_error(exc), ensure_ascii=False)}\n\n"
        except Exception:  # never leave the browser waiting on a half-open stream
            log.exception("turn stream crashed")
            yield f"event: error\ndata: {json.dumps({'code': 'internal_error', 'message': 'Something went wrong while a member was speaking.'}, ensure_ascii=False)}\n\n"

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post("/score")
async def score(req: ScoreRequest) -> dict[str, Any]:
    if not req.wave_id:
        raise HTTPException(status_code=422, detail="wave_id is required")
    if req.after_turn_id and not any(t.id == req.after_turn_id for t in req.turns):
        raise HTTPException(status_code=422, detail="after_turn_id is not in the transcript")
    return (await _impl().score(req)).model_dump()


@router.post("/checkin")
async def checkin(req: CheckinRequest) -> dict[str, Any]:
    return (await _impl().checkin(req)).model_dump()


@router.post("/answer")
async def answer(req: AnswerRequest) -> dict[str, Any]:
    if req.answer is None or not req.answer.text.strip():
        raise HTTPException(status_code=422, detail="answer.text is required")
    answered = await _impl().answer(req)
    return {"reply": answered.reply.model_dump(), "wave": answered.wave.model_dump()}


@router.post("/verdict")
async def verdict(req: VerdictRequest) -> dict[str, Any]:
    return (await _impl().verdict(req)).model_dump()


@router.post("/followup")
async def followup(req: FollowupRequest) -> dict[str, Any]:
    if req.kind == "callon" and not any(p.id == req.persona_id for p in req.personas):
        raise HTTPException(status_code=422, detail="persona_id must be someone at the table")
    if req.kind == "whatif" and len(req.question.strip()) < 4:
        raise HTTPException(status_code=422, detail="question is required for a what-if")
    followed = await _impl().followup(req)
    return {"turn": followed.turn.model_dump(), "wave": followed.wave.model_dump()}


@router.post("/translate")
async def translate(req: TranslateRequest) -> dict[str, Any]:
    """Mayura bridge: detect + translate. The council debates in English
    internally; this is how any language gets in and out. `speech` tells the
    browser whether Bulbul can voice this language natively."""
    if settings.mock:
        return {"translated": req.text, "language": "en-IN", "speech": "native"}
    translated, detected = await sarvam.translate(req.text, req.target, source=req.source)
    return {
        "translated": translated,
        "language": detected,
        "speech": "native" if voices.native_voice_for(detected, "female") else "display-only",
    }


# ---------------------------------------------------------------------------
# Speech in and out
# ---------------------------------------------------------------------------
_TTS_CACHE: OrderedDict[tuple[str, str, str, str, str], tuple[bytes, str]] = OrderedDict()
_TTS_CACHE_MAX = 240


@router.post("/tts")
async def tts(req: TTSRequest) -> Response:
    if settings.mock:
        audio, kind = mock.tts_audio()
        return Response(audio, media_type=kind, headers={"X-Sabha-Engine": "mock"})
    language = (req.language or "en-IN").strip()
    voice = voices.known_or_default(req.voice_id)
    language_code = "en-IN"
    if language not in ("", "en-IN"):
        native = voices.native_voice_for(language, req.gender)
        if native:
            voice = native
            language_code = language

    text = voices.for_speech(req.text)[:1200]
    if not text.strip():
        raise HTTPException(status_code=422, detail="Nothing to read aloud.")

    chain = [settings.tts_fallback] if language in voices.FLASH_ONLY_LANGS else _engine_chain()

    last: SarvamError | None = None
    for model in chain:
        key = (model, voice, text, req.tone, language_code)
        hit = _TTS_CACHE.get(key)
        if hit:
            _TTS_CACHE.move_to_end(key)
            return Response(hit[0], media_type=hit[1], headers={"X-Sabha-Engine": model, "X-Sabha-Cache": "hit"})
        is_pro = model == "bulbul:v4-pro"
        scripts = voices.pro_scripts(text, req.tone) if is_pro else [voices.flash_script(text)]
        try:
            # Pro is slow, so it gets one attempt before we fall through to Flash.
            parts = await asyncio.gather(
                *(sarvam.tts(script, voice, model, attempts=1 if is_pro else 2, language_code=language_code) for script in scripts)
            )
        except SarvamError as exc:
            last = exc
            # Only the server's own key teaches the gate anything lasting.
            if is_pro and sarvam.client_key() is None:
                _engine_gate.trip(exc)
            continue
        audio, kind = voices.join_audio(parts)
        _TTS_CACHE[key] = (audio, kind)
        _TTS_CACHE.move_to_end(key)
        while len(_TTS_CACHE) > _TTS_CACHE_MAX:
            _TTS_CACHE.popitem(last=False)
        return Response(audio, media_type=kind, headers={"X-Sabha-Engine": model, "X-Sabha-Cache": "miss"})

    raise HTTPException(status_code=503, detail=f"Speech is unavailable right now ({last.code if last else 'no engine'}).")


@router.post("/stt")
async def stt(
    file: Annotated[UploadFile, File()],
    keyterms: Annotated[str | None, Form()] = None,
    translate: Annotated[bool, Form()] = False,
) -> dict[str, Any]:
    """Speech in. With `translate`, Saaras returns English text no matter what
    language was spoken, so answers slot straight into the English pipeline."""
    audio = await file.read()
    if not audio:
        raise HTTPException(status_code=422, detail="The recording is empty.")
    if len(audio) > 15 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="That recording is too large. Saaras accepts up to 30 seconds.")
    if settings.mock:
        return {"transcript": mock.stt()}
    terms: list[str] = []
    if keyterms:
        try:
            terms = [str(k) for k in json.loads(keyterms) if k][:50]
        except ValueError:
            terms = []
    try:
        transcript = await sarvam.stt(audio, file.filename or "speech.webm", file.content_type, terms, translate=translate)
    except SarvamError:
        # Older Saaras deployments may not know translate mode.
        transcript = await sarvam.stt(audio, file.filename or "speech.webm", file.content_type, terms)
    return {"transcript": transcript}
