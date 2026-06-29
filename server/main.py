"""
Quiz API: POST /api/quiz/question — generates one multiple-choice question via local Ollama.

Run from repo root: uvicorn server.main:app --reload --port 8000
Requires Ollama with model llama3.2:3b (ollama pull llama3.2:3b).
"""

from __future__ import annotations

import json
import re
import uuid
from typing import Any

import ollama
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator

MODEL_NAME = "llama3.2:3b"

SYSTEM_PROMPT = """You write short holiday-travel trivia questions (Europe trips, culture, food, landmarks).
You respond with ONE JSON object only. No markdown, no code fences, no commentary.
Schema:
{"prompt": string, "choices": [string, string, string, string], "correctIndex": 0|1|2|3}
Rules: exactly four distinct choices; correctIndex is the zero-based index of the correct choice; prompt under 220 characters."""


def _ollama_chat(**kwargs: Any) -> dict[str, Any]:
    return ollama.chat(**kwargs)


def _strip_json_fence(text: str) -> str:
    t = text.strip()
    m = re.match(r"^```(?:json)?\s*\n?(.*?)\n?```\s*$", t, re.DOTALL | re.IGNORECASE)
    if m:
        return m.group(1).strip()
    return t


def _parse_question_json(raw: str) -> dict[str, Any]:
    cleaned = _strip_json_fence(raw)
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError as e:
        raise ValueError(f"Invalid JSON from model: {e}") from e


class QuestionRequest(BaseModel):
    step: int = Field(ge=0, description="Client step index; varies prompt slightly.")


class QuizQuestionOut(BaseModel):
    id: str
    prompt: str
    choices: list[str]
    correctIndex: int = Field(ge=0, le=3)

    @field_validator("choices")
    @classmethod
    def exactly_four_distinct(cls, v: list[str]) -> list[str]:
        if len(v) != 4:
            raise ValueError("choices must have exactly 4 strings")
        if len(set(s.strip() for s in v)) != 4:
            raise ValueError("choices must be distinct")
        return [s.strip() for s in v]


def _build_user_message(step: int, strict: bool) -> str:
    extra = (
        " Output only the raw JSON object, first character { last character }."
        if strict
        else " Output only the JSON object."
    )
    return f"Question number {step + 1}.{extra}"


def generate_quiz_question(step: int) -> QuizQuestionOut:
    """Call Ollama twice at most if the first reply fails validation."""
    last_err: str | None = None
    for attempt, strict in enumerate((False, True)):
        user_msg = _build_user_message(step, strict=strict)
        try:
            resp = _ollama_chat(
                model=MODEL_NAME,
                messages=[
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": user_msg},
                ],
                options={"temperature": 0.65 if attempt == 0 else 0.35},
            )
            content = resp.get("message", {}).get("content")
            if not content or not isinstance(content, str):
                raise ValueError("Empty model response")
            data = _parse_question_json(content)
            q = QuizQuestionOut.model_validate(
                {
                    "id": f"llm-{step}-{uuid.uuid4().hex[:12]}",
                    "prompt": data.get("prompt", ""),
                    "choices": data.get("choices", []),
                    "correctIndex": data.get("correctIndex", -1),
                }
            )
            return q
        except (ValueError, TypeError, KeyError) as e:
            last_err = str(e)
        except Exception as e:
            last_err = f"{type(e).__name__}: {e}"

    raise HTTPException(
        status_code=502,
        detail=last_err or "Model did not return a valid question",
    )


app = FastAPI(title="Holiday Quiz API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.post("/api/quiz/question", response_model=QuizQuestionOut)
def post_quiz_question(body: QuestionRequest) -> QuizQuestionOut:
    return generate_quiz_question(body.step)
