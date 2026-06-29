import { useState } from "react";
import { QuizScreen } from "./components/QuizScreen";
import type { QuestionDataSource } from "./quiz/questionTypes";

export function App() {
  const [dataSource, setDataSource] = useState<QuestionDataSource>("stub");

  return (
    <div className="app-shell">
      <header className="app-header">
        <h1 className="app-title">Holiday Quiz</h1>
        <p className="app-subtitle">Quick recall from past trips</p>
        <div className="source-switch" role="group" aria-label="Question source">
          <button
            type="button"
            className={`source-switch__btn${dataSource === "stub" ? " source-switch__btn--active" : ""}`}
            onClick={() => setDataSource("stub")}
            aria-pressed={dataSource === "stub"}
          >
            Stubbed
          </button>
          <button
            type="button"
            className={`source-switch__btn${dataSource === "llm" ? " source-switch__btn--active" : ""}`}
            onClick={() => setDataSource("llm")}
            aria-pressed={dataSource === "llm"}
          >
            Local LLM
          </button>
        </div>
      </header>
      <main>
        <QuizScreen key={dataSource} dataSource={dataSource} />
      </main>
    </div>
  );
}
