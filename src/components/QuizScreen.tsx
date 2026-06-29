import { useCallback, useEffect, useMemo, useState } from "react";
import type { AnswerIndex, QuestionDataSource, QuizQuestion } from "@/quiz/questionTypes";
import { getNextQuestion } from "@/stub/getNextQuestion";

type Phase = "showing" | "answered";

function isAnswerIndex(n: number): n is AnswerIndex {
  return n === 0 || n === 1 || n === 2 || n === 3;
}

function parseQuizQuestionPayload(data: unknown): QuizQuestion | null {
  if (!data || typeof data !== "object") return null;
  const o = data as Record<string, unknown>;
  const id = o.id;
  const prompt = o.prompt;
  const choices = o.choices;
  const correctIndex = o.correctIndex;
  if (typeof id !== "string" || typeof prompt !== "string" || !Array.isArray(choices)) return null;
  if (choices.length !== 4 || choices.some((c) => typeof c !== "string")) return null;
  const ci = typeof correctIndex === "number" ? correctIndex : Number(correctIndex);
  if (!Number.isInteger(ci) || !isAnswerIndex(ci)) return null;
  return {
    id,
    prompt,
    choices: choices as [string, string, string, string],
    correctIndex: ci,
  };
}

export function QuizScreen({ dataSource }: { dataSource: QuestionDataSource }) {
  const [step, setStep] = useState(0);
  const [phase, setPhase] = useState<Phase>("showing");
  const [picked, setPicked] = useState<AnswerIndex | null>(null);

  const stubQuestion = useMemo(() => getNextQuestion(step), [step]);
  const [llmQuestion, setLlmQuestion] = useState<QuizQuestion | null>(null);
  const [llmLoading, setLlmLoading] = useState(dataSource === "llm");
  const [llmError, setLlmError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const question: QuizQuestion | null =
    dataSource === "stub" ? stubQuestion : llmQuestion;

  useEffect(() => {
    if (dataSource !== "llm") return;

    const ac = new AbortController();
    setLlmLoading(true);
    setLlmError(null);
    setLlmQuestion(null);
    setPhase("showing");
    setPicked(null);

    const base = import.meta.env.VITE_QUIZ_API_BASE ?? "";

    void (async () => {
      try {
        const res = await fetch(`${base}/api/quiz/question`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ step }),
          signal: ac.signal,
        });
        const raw: unknown = await res.json().catch(() => null);
        if (!res.ok) {
          const detail =
            raw && typeof raw === "object" && "detail" in raw
              ? String((raw as { detail: unknown }).detail)
              : res.statusText;
          throw new Error(detail || `Request failed (${res.status})`);
        }
        const q = parseQuizQuestionPayload(raw);
        if (!q) throw new Error("Invalid question payload from server");
        if (!ac.signal.aborted) setLlmQuestion(q);
      } catch (e) {
        if (ac.signal.aborted) return;
        const msg = e instanceof Error ? e.message : "Unknown error";
        setLlmError(msg);
      } finally {
        if (!ac.signal.aborted) setLlmLoading(false);
      }
    })();

    return () => ac.abort();
  }, [dataSource, step, retryToken]);

  const locked = phase === "answered";

  const isCorrect = useMemo(() => {
    if (picked === null || question === null) return null;
    return picked === question.correctIndex;
  }, [picked, question]);

  const handlePick = useCallback(
    (index: AnswerIndex) => {
      if (locked || question === null) return;
      setPicked(index);
      setPhase("answered");
    },
    [locked, question],
  );

  const handleNext = useCallback(() => {
    setStep((s) => s + 1);
    setPicked(null);
    setPhase("showing");
  }, []);

  const handleRetry = useCallback(() => {
    setRetryToken((t) => t + 1);
  }, []);

  if (dataSource === "llm" && llmLoading) {
    return (
      <section className="quiz-card" aria-busy="true" aria-live="polite">
        <p className="quiz-prompt quiz-prompt--muted">Generating question…</p>
        <p className="quiz-loading-hint">Using local Ollama ({`llama3.2:3b`}). Ensure the API is running on port 8000.</p>
      </section>
    );
  }

  if (dataSource === "llm" && llmError !== null) {
    return (
      <section className="quiz-card quiz-card--error" aria-live="assertive">
        <p className="quiz-error-title">Could not load a question</p>
        <p className="quiz-error-detail">{llmError}</p>
        <button type="button" className="quiz-next" onClick={handleRetry}>
          Retry
        </button>
      </section>
    );
  }

  if (question === null) {
    return null;
  }

  return (
    <section className="quiz-card" aria-live="polite">
      <p className="quiz-prompt">{question.prompt}</p>
      <ul className="quiz-options">
        {question.choices.map((label, i) => {
          const idx = i as AnswerIndex;
          const selected = picked === idx;
          const isRightChoice = idx === question.correctIndex;
          let optionClass = "quiz-option";
          if (locked) {
            if (isRightChoice) optionClass += " quiz-option--correct";
            else if (selected) optionClass += " quiz-option--wrong";
          } else if (selected) {
            optionClass += " quiz-option--active";
          }
          return (
            <li key={`${question.id}-${idx}`}>
              <button
                type="button"
                className={optionClass}
                onClick={() => handlePick(idx)}
                disabled={locked}
                aria-pressed={selected}
              >
                <span className="quiz-option-label">{String.fromCharCode(65 + idx)}.</span>
                <span>{label}</span>
              </button>
            </li>
          );
        })}
      </ul>

      {locked && picked !== null && (
        <div className="quiz-feedback" role="status">
          <p className={isCorrect ? "feedback-line feedback-line--ok" : "feedback-line feedback-line--bad"}>
            {isCorrect ? "Correct — nice recall." : "Not quite — review the highlight below."}
          </p>
          <p className="feedback-answer">
            Correct answer: <strong>{question.choices[question.correctIndex]}</strong>
          </p>
          <button type="button" className="quiz-next" onClick={handleNext}>
            Next question
          </button>
        </div>
      )}
    </section>
  );
}
