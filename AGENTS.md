# AGENTS.md

## Cursor Cloud specific instructions

Holiday Quiz is a single, self-contained front-end app — Vite + React 19 + TypeScript. There is no backend, no database, and no runtime network calls (quiz questions are stubbed in `src/stub/getNextQuestion.ts`). Everything runs in the browser.

- Package manager is npm (a `package-lock.json` is committed). Dependency install is handled by the startup update script.
- Scripts (see `package.json`): `npm run dev` (Vite dev server), `npm run build` (`tsc -b && vite build`), `npm run preview` (serve the production build).
- Dev server: `npm run dev` serves on `http://localhost:5173/`. Run it via a background/tmux session for manual testing.
- Lint/typecheck: there is no ESLint config. The effective type check is `tsc -b`, which `npm run build` runs before bundling. Use `npm run build` (or `npx tsc -b`) to validate types.
- There is no automated test suite (no test runner configured). Verify changes by building and by exercising the quiz in the browser (answer a question, confirm correct/incorrect feedback, advance with "Next question").
- Path alias `@/` maps to `src/` (configured in both `vite.config.ts` and `tsconfig.app.json`); keep them in sync if you change it.
