"""Drive one full Sabha session against a running server and print a compact report.

    .venv/bin/python scripts/smoke.py --url http://127.0.0.1:8000
    .venv/bin/python scripts/smoke.py --resume        # continue the saved session
    .venv/bin/python scripts/smoke.py --skip-speech

Live or offline is decided by the server, not this script (SABHA_MOCK=1 on the
server = offline). Against a live server, one run costs about the same as one
demo session — a few rupees, mostly speech — so use it deliberately. Progress
is saved to /tmp/sabha-session.json after every stage, and --resume picks up
from the first unfinished stage so a late failure does not re-spend the early ones.
"""
from __future__ import annotations

import argparse
import concurrent.futures
import io
import json
import time
import wave
from pathlib import Path

import httpx

DILEMMA = (
    "I'm thinking of settling in Japan permanently, but I'm unsure whether "
    "moving there from India is the right decision."
)
SAVE_PATH = Path("/tmp/sabha-session.json")


class SmokeFailure(Exception):
    pass


def sse(response) -> dict:
    """Read a /api/turn stream: return the final turn (or raise on an error event)."""
    event, data, turn = "message", "", None
    for line in response.iter_lines():
        if not line:
            if event == "error":
                raise SmokeFailure(f"stream error: {data}")
            event, data = "message", ""
            continue
        if line.startswith("event:"):
            event = line[6:].strip()
        elif line.startswith("data:"):
            data = line[5:].strip()
            if event == "done":
                turn = json.loads(data)["turn"]
    assert turn and turn["text"], "stream ended without a turn"
    return turn


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://127.0.0.1:8000")
    parser.add_argument("--dilemma", default=DILEMMA)
    parser.add_argument("--skip-speech", action="store_true")
    parser.add_argument("--resume", action="store_true", help="continue /tmp/sabha-session.json")
    args = parser.parse_args()

    client = httpx.Client(base_url=args.url, timeout=120)
    report: list[str] = []
    spent = 0.0
    turns: list[dict] = []
    waves: list[dict] = []
    ctx: dict | None = None

    def save() -> None:
        if ctx is not None:
            SAVE_PATH.write_text(json.dumps({"ctx": ctx, "turns": turns, "waves": waves}))

    def call(method: str, path: str, **kwargs):
        nonlocal spent
        started = time.perf_counter()
        resp = client.request(method, path, **kwargs)
        seconds = time.perf_counter() - started
        spent += seconds
        if resp.status_code >= 400:
            try:
                body = resp.json()
            except ValueError:
                body = resp.text[:300]
            raise SmokeFailure(f"{method} {path} → {resp.status_code} in {seconds:.1f}s\n{json.dumps(body, indent=2)[:1600]}")
        return resp, seconds

    failure: Exception | None = None
    try:
        resp, sec = call("GET", "/api/health")
        health = resp.json()
        report.append(
            f"health {sec:.1f}s  mock={health.get('mock')}  services="
            + json.dumps(health.get("services") or health.get("error"))
        )

        if args.resume and SAVE_PATH.exists():
            saved = json.loads(SAVE_PATH.read_text())
            ctx, turns, waves = saved["ctx"], saved["turns"], saved["waves"]
            report.append(f"resumed: {len(turns)} turns, {len(waves)} waves already done")
        else:
            resp, sec = call("POST", "/api/assemble", json={"dilemma": args.dilemma})
            council = resp.json()
            ctx = {
                "dilemma": args.dilemma,
                "title": council["title"],
                "options": council["options"],
                "personas": council["personas"],
            }
            report.append(
                f"assemble {sec:.1f}s  \"{council['title']}\"  " + " / ".join(o["short"] for o in ctx["options"])
            )
            save()

        assert ctx is not None
        personas, options = ctx["personas"], ctx["options"]
        names = {p["id"]: p["name"] for p in personas}
        for p in personas:
            report.append(f"   · {p['name']} — {p['role']} | {p['priority']} | if: {p['change_condition']}")

        def scored(turn_id: str) -> bool:
            return any(w["after_turn_id"] == turn_id for w in waves)

        def score(wave_id: str, label: str, after: str | None = None) -> dict:
            body = {**ctx, "turns": turns, "wave_id": wave_id, "wave_label": label, "after_turn_id": after}
            resp, sec = call("POST", "/api/score", json=body)
            wave = resp.json()
            waves.append(wave)
            shifted = []
            previous = [w for w in waves if w["after_turn_id"] and w["after_turn_id"] != "ack"]
            if len(previous) > 1:
                prev = previous[-2]["stances"]
                for pid, stance in wave["stances"].items():
                    delta = max(abs(stance[k] - prev[pid].get(k, 0)) for k in stance)
                    if delta >= 0.05:
                        shifted.append(f"{names.get(pid, pid)} {delta * 100:.0f}")
            extra = f" tone={wave['tone']}" + (f" quote=\"{wave['quote'][:46]}…\"" if wave.get("quote") else "")
            report.append(f"   score {sec:.1f}s{extra}  shifts≥5: {', '.join(shifted) or 'none'}")
            save()
            return wave

        def latest_stances() -> dict:
            return waves[-1]["stances"]

        if not any(w["id"] == "w0" for w in waves):
            score("w0", "Start")

        n = len(personas)

        # Openings are blind, so the browser fires them in parallel with explicit ids.
        missing = [i for i in range(n) if not any(t["phase"] == "opening" and t["speaker_id"] == personas[i]["id"] for t in turns)]
        if missing:
            stances = latest_stances()

            def opening(index: int) -> dict:
                persona = personas[index]
                body = {**ctx, "turns": [], "phase": "opening", "speaker_id": persona["id"], "turn_id": f"t{index + 1}", "stances": stances}
                resp, sec = call("POST", "/api/turn", json=body)
                turn = sse(resp)
                report.append(f"   opening {sec:.1f}s {persona['name']}: {turn['text'][:300]}")
                return turn

            started = time.perf_counter()
            with concurrent.futures.ThreadPoolExecutor(max_workers=len(missing)) as pool:
                turns.extend(pool.map(opening, missing))
            report.append(f"openings ({len(missing)}, parallel) {time.perf_counter() - started:.1f}s total")
            save()

        for turn in [t for t in turns if t["phase"] == "opening" and not scored(t["id"])]:
            score(turn["id"], f"After {turn['id']}", turn["id"])

        def replies(phase: str) -> None:
            for _ in range(n - sum(1 for t in turns if t["phase"] == phase)):
                body = {**ctx, "turns": turns, "phase": phase, "stances": latest_stances(), "answer": ctx.get("answer")}
                resp, sec = call("POST", "/api/turn", json=body)
                turn = sse(resp)
                turns.append(turn)
                report.append(f"   {phase} {sec:.1f}s {names[turn['speaker_id']]} → {names.get(turn.get('target_id'), '')}: {turn['text'][:300]}")
                save()
                score(turn["id"], f"{phase} {names[turn['speaker_id']]}", turn["id"])

        replies("r1")

        if ctx.get("answer") is None:
            resp, sec = call("POST", "/api/checkin", json={**ctx, "turns": turns, "stances": latest_stances()})
            checkin = resp.json()
            report.append(f"checkin {sec:.1f}s ({names.get(checkin['asked_by'], 'council')})  {checkin['question']}")
            for option in checkin["options"]:
                report.append(f"      ○ {option['label']}")
            ctx["answer"] = {"question": checkin["question"], "text": checkin["options"][0]["label"]}
            save()
            resp, sec = call("POST", "/api/answer", json={**ctx, "turns": turns, "stances": latest_stances(), "asked_by": checkin["asked_by"]})
            answered = resp.json()
            turns.append(answered["reply"])
            waves.append(answered["wave"])
            report.append(f"answer {sec:.1f}s  {answered['reply']['text'][:200]}  tone={answered['wave']['tone']}")
            save()

        replies("r2")

        resp, sec = call("POST", "/api/verdict", json={**ctx, "turns": turns, "stances": latest_stances()})
        verdict = resp.json()
        report.append(f"verdict {sec:.1f}s  \"{verdict['headline']}\"")
        report.append(f"      conclusion: {verdict['conclusion']}")
        for item in verdict["agreements"]:
            report.append(f"      ✓ {item}")
        for item in verdict["disagreements"]:
            report.append(f"      ✗ {' vs '.join(item['between'])} · {item['topic']}: {item['detail']}")
        for item in verdict["next_steps"]:
            report.append(f"      □ {item}")

        followups = (
            ("whatif", {"question": "What if I had twice the savings?"}),
            ("callon", {"persona_id": personas[0]["id"], "question": "What reassures you most?"}),
        )
        for kind, extra in followups:
            resp, sec = call("POST", "/api/followup", json={**ctx, "turns": turns, "stances": latest_stances(), "kind": kind, **extra})
            followed = resp.json()
            who = names[followed["turn"]["speaker_id"]]
            before, after = latest_stances()[followed["turn"]["speaker_id"]], followed["wave"]["stances"][followed["turn"]["speaker_id"]]
            report.append(f"followup {kind} {sec:.1f}s {who}: {followed['turn']['text'][:200]}")
            report.append(f"      {who} before {before} → after {after}")
            turns.append(followed["turn"])
            waves.append(followed["wave"])
        save()

        if not args.skip_speech:
            resp, sec = call("POST", "/api/tts", json={"text": turns[0]["text"], "voice_id": personas[0]["voice"]["id"], "tone": "confused"})
            report.append(
                f"tts {sec:.1f}s  {len(resp.content)} bytes  {resp.headers.get('content-type')}  engine={resp.headers.get('x-sabha-engine')}"
            )
            out = Path("/tmp/sabha-smoke-turn" + (".wav" if "wav" in resp.headers.get("content-type", "") else ".mp3"))
            out.write_bytes(resp.content)
            report.append(f"      saved {out}")

            buf = io.BytesIO()
            with wave.open(buf, "wb") as handle:
                handle.setnchannels(1)
                handle.setsampwidth(2)
                handle.setframerate(16000)
                handle.writeframes(b"\x00\x00" * 16000)
            resp, sec = call("POST", "/api/stt", files={"file": ("silence.wav", buf.getvalue(), "audio/wav")})
            report.append(f"stt {sec:.1f}s  \"{resp.json()['transcript'][:120]}\"")

        resp, _ = call("GET", "/api/usage")
        report.append(f"usage {json.dumps(resp.json())}")
    except SmokeFailure as exc:
        failure = exc
    except Exception as exc:  # keep the partial report
        failure = exc
    finally:
        client.close()

    print("\n".join(report))
    if failure is not None:
        print(f"\n✗ stopped: {failure}")
        print(f"  ({len(turns)} turns, {len(waves)} waves completed — rerun with --resume to continue)")
        raise SystemExit(1) from failure
    print(f"\n✓ full session ok — {len(turns)} turns, {len(waves)} waves, {spent:.1f}s of request time")


if __name__ == "__main__":
    main()
