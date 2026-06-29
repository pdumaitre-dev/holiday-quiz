/**
 * Shared contract for question providers. Stub: `../stub/getNextQuestion`;
 * local LLM: POST `/api/quiz/question` (see `server/main.py`).
 */
export type AnswerIndex = 0 | 1 | 2 | 3;

export type QuestionDataSource = "stub" | "llm";

export type QuizQuestion = {
  id: string;
  prompt: string;
  /** Exactly four choices; index matches `correctIndex`. */
  choices: readonly [string, string, string, string];
  correctIndex: AnswerIndex;
};
