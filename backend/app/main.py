"""Sabha API entry point.

    uvicorn app.main:app --port 8000          (from the backend/ folder)

In development the Vite server talks to this on :8000. For the demo, the built
frontend is served from frontend/dist by this same process, so one command runs
everything.
"""
from __future__ import annotations

from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import sarvam
from .config import settings
from .routers.api import public_error, router, status_for
from .sarvam import SarvamError


@asynccontextmanager
async def lifespan(_: FastAPI):
    yield
    await sarvam.aclose()


app = FastAPI(title="Sabha API", version="0.1.0", lifespan=lifespan, docs_url="/api/docs")
logging.getLogger("sabha").setLevel(logging.INFO)


class ClientKeyMiddleware:
    """Lift `X-Sarvam-Key` into the request context so every Sarvam call in
    this request uses the visitor's own key. The key is kept only for the
    lifetime of the request — never stored or logged."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http":
            headers = {k.decode("latin-1").lower(): v.decode("latin-1") for k, v in scope.get("headers", [])}
            key = (headers.get("x-sarvam-key") or "").strip()
            if key:
                async with sarvam.key_override(key):
                    await self.app(scope, receive, send)
                return
        await self.app(scope, receive, send)


app.add_middleware(ClientKeyMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Sabha-Engine", "X-Sabha-Cache"],
)
app.include_router(router)


@app.exception_handler(SarvamError)
async def sarvam_error_handler(_, exc: SarvamError) -> JSONResponse:
    body = public_error(exc)
    logging.getLogger("sabha.api").warning("sarvam error: %s %s %s | %s", exc.service, exc.status, exc.code, exc.message)
    if settings.debug_errors:
        body["detail"] = f"[{exc.service} {exc.status} {exc.code}] {exc.message}"
    return JSONResponse(
        status_code=status_for(body["code"]),
        content={"error": {**body, "service": exc.service, "request_id": exc.request_id}},
    )


@app.exception_handler(StarletteHTTPException)
async def http_error_handler(_, exc: StarletteHTTPException) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": {"code": f"http_{exc.status_code}", "message": str(exc.detail)}},
    )


@app.exception_handler(RequestValidationError)
async def validation_error_handler(_, exc: RequestValidationError) -> JSONResponse:
    first = exc.errors()[0] if exc.errors() else {}
    where = ".".join(str(p) for p in first.get("loc", [])[1:])
    return JSONResponse(
        status_code=422,
        content={"error": {"code": "invalid_request", "message": f"{where}: {first.get('msg', 'invalid request')}"}},
    )


# One process for the demo: serve the built frontend when it is present.
_dist = settings.frontend_dist
if (_dist / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=_dist / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    async def spa(path: str) -> FileResponse:
        target = (_dist / path).resolve()
        if path and target.is_file() and target.is_relative_to(_dist.resolve()):
            return FileResponse(target)
        return FileResponse(_dist / "index.html")
