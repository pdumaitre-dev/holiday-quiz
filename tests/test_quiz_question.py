import json

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from server.main import app, generate_quiz_question


@pytest.fixture
def client():
    return TestClient(app)


def test_post_quiz_question_success(monkeypatch, client):
    payload = {
        "prompt": "Which city is known for the Alhambra?",
        "choices": ["Seville", "Granada", "Córdoba", "Toledo"],
        "correctIndex": 1,
    }

    def fake_chat(**kwargs):
        return {"message": {"content": json.dumps(payload)}}

    monkeypatch.setattr("server.main._ollama_chat", fake_chat)
    res = client.post("/api/quiz/question", json={"step": 0})
    assert res.status_code == 200
    data = res.json()
    assert data["prompt"] == payload["prompt"]
    assert data["choices"] == payload["choices"]
    assert data["correctIndex"] == 1
    assert data["id"].startswith("llm-0-")


def test_post_quiz_question_json_fence(monkeypatch, client):
    inner = {
        "prompt": "Test?",
        "choices": ["A", "B", "C", "D"],
        "correctIndex": 3,
    }
    fenced = "```json\n" + json.dumps(inner) + "\n```"

    def fake_chat(**kwargs):
        return {"message": {"content": fenced}}

    monkeypatch.setattr("server.main._ollama_chat", fake_chat)
    res = client.post("/api/quiz/question", json={"step": 2})
    assert res.status_code == 200
    assert res.json()["correctIndex"] == 3


def test_post_quiz_question_validation_fails_then_retry(monkeypatch, client):
    calls = []

    def fake_chat(**kwargs):
        calls.append(kwargs)
        if len(calls) == 1:
            return {"message": {"content": "not json"}}
        return {
            "message": {
                "content": json.dumps(
                    {
                        "prompt": "Retry ok?",
                        "choices": ["w", "x", "y", "z"],
                        "correctIndex": 0,
                    }
                )
            }
        }

    monkeypatch.setattr("server.main._ollama_chat", fake_chat)
    res = client.post("/api/quiz/question", json={"step": 0})
    assert res.status_code == 200
    assert res.json()["prompt"] == "Retry ok?"
    assert len(calls) == 2


def test_post_quiz_question_step_negative(client):
    res = client.post("/api/quiz/question", json={"step": -1})
    assert res.status_code == 422


def test_generate_raises_502_after_two_bad(monkeypatch):
    def fake_chat(**kwargs):
        return {"message": {"content": "{}"}}

    monkeypatch.setattr("server.main._ollama_chat", fake_chat)
    with pytest.raises(HTTPException) as exc_info:
        generate_quiz_question(0)
    assert exc_info.value.status_code == 502
