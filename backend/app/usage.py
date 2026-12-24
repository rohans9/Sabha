"""Append-only usage log and rough INR cost estimates.

Prices are Sarvam's pay-as-you-go list prices (Dec 2026). Bulbul v4 Pro is
pre-release and has no public price, so its rate is an assumption you can
override with SABHA_TTS_PRO_INR_PER_1K.
"""
from __future__ import annotations

import json
import os
import threading
import time
from typing import Any

from .config import settings

PRICES = {
    "llm_in_per_1m": 15.0,
    "llm_out_per_1m": 60.0,
    "prism_in_per_1m": 4.0,
    "tts_per_1k": {
        "bulbul:v4-flash": 1.0,
        "bulbul:v3": 3.0,
        "bulbul:v4-pro": float(os.getenv("SABHA_TTS_PRO_INR_PER_1K", "3")),
    },
    "stt_per_min": 0.49,
}

_lock = threading.Lock()
_PROCESS_START = time.time()


def entry_cost_inr(entry: dict[str, Any]) -> float:
    """Cost of one log line, by service. Unknown shapes cost nothing."""
    event = entry.get("event")
    if event == "llm":
        return (
            entry.get("prompt_tokens", 0) / 1e6 * PRICES["llm_in_per_1m"]
            + entry.get("completion_tokens", 0) / 1e6 * PRICES["llm_out_per_1m"]
        )
    if event == "prism":
        return entry.get("input_tokens", 0) / 1e6 * PRICES["prism_in_per_1m"]
    if event == "tts":
        rate = PRICES["tts_per_1k"].get(entry.get("model"), 0.0)
        return entry.get("chars", 0) / 1000 * rate
    if event == "stt":
        return entry.get("seconds", 0) / 60 * PRICES["stt_per_min"]
    return 0.0


def log(event: str, **fields: Any) -> None:
    """Never raises: logging must not break a request."""
    if settings.mock:
        return
    entry = {"ts": time.time(), "event": event, **fields}
    entry["cost_inr"] = round(entry_cost_inr(entry), 6)
    try:
        settings.usage_log.parent.mkdir(parents=True, exist_ok=True)
        with _lock:
            with settings.usage_log.open("a", encoding="utf-8") as handle:
                handle.write(json.dumps(entry, ensure_ascii=False) + "\n")
    except OSError:
        pass


def totals() -> dict[str, Any]:
    """Running totals: everything ever logged, plus what this server process spent."""
    out: dict[str, Any] = {"calls": 0, "cost_inr": 0.0, "by_service": {}, "session_cost_inr": 0.0}
    try:
        lines = settings.usage_log.read_text(encoding="utf-8").splitlines()
    except OSError:
        lines = []
    for line in lines:
        try:
            entry = json.loads(line)
        except ValueError:
            continue
        cost = entry.get("cost_inr")
        if cost is None:
            cost = entry_cost_inr(entry)
        bucket = out["by_service"].setdefault(entry.get("event", "other"), {"calls": 0, "cost_inr": 0.0})
        out["calls"] += 1
        out["cost_inr"] += cost
        bucket["calls"] += 1
        bucket["cost_inr"] = round(bucket["cost_inr"] + cost, 6)
        if entry.get("ts", 0) >= _PROCESS_START:
            out["session_cost_inr"] += cost
    out["cost_inr"] = round(out["cost_inr"], 4)
    out["session_cost_inr"] = round(out["session_cost_inr"], 4)
    return out
