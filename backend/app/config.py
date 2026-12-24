"""Runtime configuration, read from the environment and `backend/.env`."""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BACKEND_DIR / ".env")


def _flag(name: str, default: bool = False) -> bool:
    raw = os.getenv(name)
    if raw is None or raw.strip() == "":
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


@dataclass(frozen=True)
class Settings:
    api_key: str = os.getenv("SARVAM_API_KEY", "").strip()
    base_url: str = os.getenv("SARVAM_BASE_URL", "https://api.sarvam.ai").rstrip("/")
    cors_origins: str = os.getenv(
        "SABHA_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    )

    mock: bool = _flag("SABHA_MOCK")
    # Include Sarvam's raw error text in API errors. Helpful while developing;
    # leave off on a public deployment.
    debug_errors: bool = _flag("SABHA_DEBUG_ERRORS")

    # Model ids. Always sent explicitly; Sarvam's defaults change over time.
    llm_model: str = "sarvam-105b"
    prism_model: str = "sarvam-prism"
    stt_model: str = "saaras:v4"
    tts_preferred: str = os.getenv("SABHA_TTS_PREFERRED", "bulbul:v4-pro")
    tts_fallback: str = "bulbul:v4-flash"

    # Seconds. Bulbul v4 Pro regularly exceeds the SDK's 60s default.
    chat_timeout: float = 90.0
    prism_timeout: float = 70.0
    tts_timeout: float = 90.0
    stt_timeout: float = 45.0

    frontend_dist: Path = BACKEND_DIR.parent / "frontend" / "dist"
    usage_log: Path = BACKEND_DIR / "logs" / "usage.jsonl"

    @property
    def has_key(self) -> bool:
        return bool(self.api_key)

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
