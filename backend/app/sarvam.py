"""Thin async wrappers over the four Sarvam APIs Sabha uses.

Everything is plain REST rather than the SDK: it is the same contract the docs
show with cURL, and it keeps Bulbul v4 Pro usable without pinning an alpha SDK.
Model ids are always sent explicitly because Sarvam's defaults change.
"""
from __future__ import annotations

import asyncio
import base64
import json
import random
import re
import time
from contextlib import asynccontextmanager
from contextvars import ContextVar
from typing import Any, AsyncIterator

import httpx

from . import usage
from .config import settings
from .voices import split_for_pro

RETRYABLE = {429, 500, 502, 503, 504}
TRANSLATE_CHAR_LIMIT = 950  # mayura:v1 accepts 1000 chars per request

# A visitor's own key for the current request (bring-your-own-key deployments).
# The middleware sets it; nothing here ever stores or logs it.
_client_key: ContextVar[str | None] = ContextVar("sabha_client_key", default=None)


def client_key() -> str | None:
    """The key supplied by this request's browser, or None."""
    return _client_key.get()


def auth_is_client() -> bool:
    return bool(_client_key.get())


def active_key() -> str:
    """The key for this request: the visitor's if given, else the server's."""
    return _client_key.get() or settings.api_key


@asynccontextmanager
async def key_override(key: str | None):
    """Use `key` for every Sarvam call made inside this block."""
    token = _client_key.set(key)
    try:
        yield
    finally:
        _client_key.reset(token)


class SarvamError(Exception):
    """A failed Sarvam call, normalised so the API layer can map it for the browser."""

    def __init__(
        self,
        service: str,
        status: int,
        code: str,
        message: str,
        request_id: str | None = None,
    ) -> None:
        super().__init__(message)
        self.service = service
        self.status = status
        self.code = code
        self.message = message
        self.request_id = request_id


_client: httpx.AsyncClient | None = None


def client() -> httpx.AsyncClient:
    global _client
    if _client is None:
        _client = httpx.AsyncClient(base_url=settings.base_url)
    return _client


async def aclose() -> None:
    global _client
    if _client is not None:
        await _client.aclose()
        _client = None


def _auth() -> dict[str, str]:
    return {"api-subscription-key": active_key()}


def _error(service: str, resp: httpx.Response) -> SarvamError:
    try:
        body = resp.json()
    except ValueError:
        body = None
    err = body.get("error") if isinstance(body, dict) else None
    if not isinstance(err, dict):
        err = body if isinstance(body, dict) else {}
    message = err.get("message") or resp.text[:300] or resp.reason_phrase
    code = err.get("code") or f"http_{resp.status_code}"
    request_id = err.get("request_id") or resp.headers.get("x-request-id")
    return SarvamError(service, resp.status_code, str(code), str(message), request_id)


async def _backoff(attempt: int, retry_after: str | None = None) -> None:
    if retry_after:
        try:
            await asyncio.sleep(min(float(retry_after), 8.0))
            return
        except ValueError:
            pass
    await asyncio.sleep(min(0.6 * (2 ** (attempt - 1)), 6.0) * (0.7 + random.random() * 0.6))


async def _send(
    service: str,
    method: str,
    url: str,
    *,
    json_body: dict | None = None,
    data: dict | None = None,
    files: dict | None = None,
    timeout: float,
    attempts: int = 3,
) -> httpx.Response:
    """One request with retries on the statuses Sarvam says to retry."""
    for attempt in range(1, attempts + 1):
        resp: httpx.Response | None = None
        try:
            resp = await client().request(
                method, url, json=json_body, data=data, files=files, headers=_auth(), timeout=timeout
            )
        except httpx.TimeoutException as exc:
            err = SarvamError(service, 504, "timeout", f"{service} did not respond in time ({type(exc).__name__})")
        except httpx.TransportError as exc:
            err = SarvamError(service, 503, "network_error", f"Could not reach Sarvam: {exc}")
        else:
            if resp.status_code < 400:
                return resp
            err = _error(service, resp)
            if resp.status_code not in RETRYABLE:
                raise err
        if attempt == attempts:
            raise err
        await _backoff(attempt, resp.headers.get("retry-after") if resp is not None else None)
    raise AssertionError("unreachable")


# ---------------------------------------------------------------------------
# Sarvam 105B — chat completions
# ---------------------------------------------------------------------------
def _chat_body(
    system: str,
    user: str,
    *,
    temperature: float,
    max_tokens: int,
    reasoning: str,
    **extra: Any,
) -> dict[str, Any]:
    body: dict[str, Any] = {
        "model": settings.llm_model,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        "temperature": temperature,
        "max_tokens": max_tokens,
        **extra,
    }
    # Thinking is ON by default; the API only switches it off on an explicit null.
    body["reasoning_effort"] = None if reasoning == "none" else reasoning
    return body


def parse_json_object(raw: str) -> dict[str, Any]:
    """Tolerant parse: the API promises JSON, but never trust it blindly."""
    text = raw.strip()
    if text.startswith("```"):
        text = re.sub(r"^```[a-zA-Z]*\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    try:
        return json.loads(text)
    except ValueError:
        start, end = text.find("{"), text.rfind("}")
        if start == -1 or end <= start:
            raise
        return json.loads(text[start : end + 1])


async def chat_json_object(
    system: str,
    user: str,
    *,
    schema: dict[str, Any],
    name: str,
    temperature: float = 0.4,
    max_tokens: int = 3000,
    reasoning: str = "low",
) -> dict[str, Any]:
    body = _chat_body(
        system,
        user,
        temperature=temperature,
        max_tokens=max_tokens,
        reasoning=reasoning,
        response_format={
            "type": "json_schema",
            "json_schema": {"name": name, "strict": True, "schema": schema},
        },
    )
    resp = await _send("llm", "POST", "/v1/chat/completions", json_body=body, timeout=settings.chat_timeout)
    data = resp.json()
    choice = data["choices"][0]
    message = choice.get("message") or {}
    raw = message.get("content") or ""
    stats = data.get("usage") or {}
    usage.log(
        "llm",
        call=name,
        prompt_tokens=stats.get("prompt_tokens", 0),
        completion_tokens=stats.get("completion_tokens", 0),
    )
    if not raw.strip():
        raise SarvamError(
            "llm",
            502,
            "empty_output",
            f"The model returned no content (finish_reason={choice.get('finish_reason')}).",
            data.get("id"),
        )
    return parse_json_object(raw)


async def chat_text(
    system: str,
    user: str,
    *,
    temperature: float = 0.8,
    max_tokens: int = 260,
    reasoning: str = "none",
) -> str:
    body = _chat_body(system, user, temperature=temperature, max_tokens=max_tokens, reasoning=reasoning)
    resp = await _send("llm", "POST", "/v1/chat/completions", json_body=body, timeout=settings.chat_timeout)
    data = resp.json()
    stats = data.get("usage") or {}
    usage.log(
        "llm",
        call="text",
        prompt_tokens=stats.get("prompt_tokens", 0),
        completion_tokens=stats.get("completion_tokens", 0),
    )
    return (data["choices"][0].get("message") or {}).get("content") or ""


async def chat_stream(
    system: str,
    user: str,
    *,
    temperature: float = 0.85,
    max_tokens: int = 900,
    reasoning: str = "none",
) -> AsyncIterator[tuple[str, Any]]:
    """Yields ("delta", text) pieces, ("usage", {...}), then ("finish", reason).

    The token budget is generous because reasoning tokens count against it on
    this API, and a tight cap cuts the audible line mid-sentence."""
    body = _chat_body(
        system, user, temperature=temperature, max_tokens=max_tokens, reasoning=reasoning, stream=True
    )
    timeout = httpx.Timeout(connect=20.0, read=settings.chat_timeout, write=30.0, pool=30.0)
    for attempt in range(1, 4):
        started = False
        try:
            async with client().stream(
                "POST", "/v1/chat/completions", json=body, headers=_auth(), timeout=timeout
            ) as resp:
                if resp.status_code >= 400:
                    err = _error("llm", resp)
                    if resp.status_code not in RETRYABLE or attempt == 3:
                        raise err
                else:
                    finish: str | None = None
                    async for line in resp.aiter_lines():
                        if not line.startswith("data:"):
                            continue
                        payload = line[5:].strip()
                        if payload == "[DONE]":
                            break
                        try:
                            chunk = json.loads(payload)
                        except ValueError:
                            continue
                        stats = chunk.get("usage")
                        if stats:
                            yield (
                                "usage",
                                {
                                    "prompt_tokens": stats.get("prompt_tokens", 0),
                                    "completion_tokens": stats.get("completion_tokens", 0),
                                },
                            )
                        for choice in chunk.get("choices") or []:
                            piece = (choice.get("delta") or {}).get("content")
                            if piece:
                                started = True
                                yield ("delta", piece)
                            if choice.get("finish_reason"):
                                finish = str(choice["finish_reason"])
                    if stats:
                        usage.log("llm", call="turn", prompt_tokens=stats.get("prompt_tokens", 0), completion_tokens=stats.get("completion_tokens", 0))
                    yield ("finish", finish or "stop")
                    return
        except httpx.TimeoutException as exc:
            err = SarvamError("llm", 504, "timeout", f"Stream stalled ({type(exc).__name__}).")
        except httpx.TransportError as exc:
            err = SarvamError("llm", 503, "network_error", f"Connection lost: {exc}")
        if started or attempt == 3:
            raise err
        await _backoff(attempt)


# ---------------------------------------------------------------------------
# Sarvam Prism — calibrated probabilities, no text to parse
# ---------------------------------------------------------------------------
async def decisions(state: Any, questions: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
    body = {"model": settings.prism_model, "state": state, "questions": questions}
    resp = await _send("prism", "POST", "/v2/systemone", json_body=body, timeout=settings.prism_timeout)
    data = resp.json()
    stats = data.get("usage") or {}
    usage.log("prism", questions=len(questions), input_tokens=stats.get("input_tokens", 0))
    return data.get("answers") or {}, stats


# ---------------------------------------------------------------------------
# Bulbul — text to speech
# ---------------------------------------------------------------------------
def sniff_audio(audio: bytes) -> str:
    """Trust the bytes, not our request: the codec we ask for may be ignored."""
    if audio[:4] == b"RIFF" and audio[8:12] == b"WAVE":
        return "audio/wav"
    if audio[:3] == b"ID3" or (len(audio) > 2 and audio[0] == 0xFF and (audio[1] & 0xE0) == 0xE0):
        return "audio/mpeg"
    return "application/octet-stream"


async def tts(text: str, speaker: str, model: str, *, attempts: int = 2, language_code: str = "en-IN") -> tuple[bytes, str]:
    base: dict[str, Any] = {
        "text": text, "model": model, "speaker": speaker, "language_code": language_code,
    }
    try:
        resp = await _send(
            "tts",
            "POST",
            "/text-to-speech",
            json_body={**base, "output_audio_codec": "mp3"},
            timeout=settings.tts_timeout,
            attempts=attempts,
        )
    except SarvamError as exc:
        # Older deployments may not know the codec parameter; default output is WAV.
        if exc.status not in (400, 422) or "codec" not in exc.message.lower():
            raise
        resp = await _send("tts", "POST", "/text-to-speech", json_body=base, timeout=settings.tts_timeout, attempts=attempts)
    data = resp.json()
    audio = b"".join(base64.b64decode(part) for part in data.get("audios") or [])
    usage.log("tts", model=model, chars=len(text), request_id=data.get("request_id"))
    if not audio:
        raise SarvamError("tts", 502, "empty_audio", "Bulbul returned no audio.", data.get("request_id"))
    return audio, sniff_audio(audio)


# ---------------------------------------------------------------------------
# Saaras — speech to text
# ---------------------------------------------------------------------------
async def stt(audio: bytes, filename: str, content_type: str | None, keyterms: list[str], *, translate: bool = False) -> str:
    fields: dict[str, Any] = {"model": settings.stt_model, "mode": "translate" if translate else "transcribe"}
    if keyterms:
        fields["keyterms"] = json.dumps(keyterms[:50])
    resp = await _send(
        "stt",
        "POST",
        "/speech-to-text",
        data=fields,
        files={"file": (filename, audio, content_type or "application/octet-stream")},
        timeout=settings.stt_timeout,
    )
    data = resp.json()
    usage.log("stt", seconds=len(audio) / 16000, mode=fields["mode"], request_id=data.get("request_id"))
    return (data.get("transcript") or "").strip()


# ---------------------------------------------------------------------------
# Mayura — translation: the bridge that makes Sabha speak any language
# ---------------------------------------------------------------------------
async def translate(text: str, target: str, *, source: str = "auto") -> tuple[str, str]:
    """Translate via Mayura. Returns (translated_text, detected_source_code).

    `source="auto"` lets Mayura detect the language (a mayura:v1 feature); the
    detection comes back in the response either way. Long inputs are split on
    sentence boundaries and rejoined."""
    text = (text or "").strip()
    if not text:
        return "", source
    parts = split_for_pro(text, TRANSLATE_CHAR_LIMIT)
    outs: list[str] = []
    detected = source
    for part in parts[:8]:
        resp = await _send(
            "translate",
            "POST",
            "/translate",
            json_body={
                "input": part,
                "source_language_code": source,
                "target_language_code": target,
                "model": "mayura:v1",
                "mode": "modern-colloquial",
            },
            timeout=settings.prism_timeout,
            attempts=2,
        )
        data = resp.json()
        outs.append(str(data.get("translated_text") or "").strip())
        detected = str(data.get("source_language_code") or detected)
    return " ".join(o for o in outs if o), detected


# ---------------------------------------------------------------------------
# Health
# ---------------------------------------------------------------------------
async def check(service: str, call, **kwargs: Any) -> dict[str, Any]:
    """Run one tiny live call and report ok/latency without raising."""
    started = time.perf_counter()
    try:
        await call(**kwargs)
    except SarvamError as exc:
        note = "pro_not_enabled" if exc.status == 422 else f"{exc.status} {exc.code}: {exc.message[:120]}"
        return {"ok": False, "ms": int((time.perf_counter() - started) * 1000), "note": note}
    except Exception as exc:  # malformed response, etc.
        return {"ok": False, "ms": int((time.perf_counter() - started) * 1000), "note": f"{type(exc).__name__}: {exc}"[:160]}
    return {"ok": True, "ms": int((time.perf_counter() - started) * 1000), "note": "ok"}


async def health() -> dict[str, dict[str, Any]]:
    preferred = settings.tts_preferred
    pro_voice, flash_voice = "aparna_en_companion", "simran_en_customer"
    llm, prism, flash, pro, xlate = await asyncio.gather(
        check("llm", chat_text, system="You reply with one word.", user="Say: ok", temperature=0.0, max_tokens=48, reasoning="none"),
        check(
            "prism",
            decisions,
            state="The sky is clear and it is 24 degrees outside.",
            questions={"walk": {"type": "noul", "instructions": "Is this good weather for a walk?"}},
        ),
        check("tts", tts, text="Hello from Sabha.", speaker=flash_voice, model="bulbul:v4-flash", attempts=1),
        check("tts", tts, text="Hello from Sabha.", speaker=pro_voice, model=preferred, attempts=1)
        if preferred != "bulbul:v4-flash"
        else asyncio.sleep(0, result={"ok": True, "ms": 0, "note": "skipped"}),
        check("translate", translate, text="Hello from Sabha.", target="hi-IN"),
    )
    return {"llm": llm, "prism": prism, "tts_flash": flash, "tts_preferred": pro, "translate": xlate}
