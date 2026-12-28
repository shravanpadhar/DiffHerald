# DiffHerald

Read `PROJECT_END_TO_END.md` first. Its rules at the top always apply. Changes from it are in `docs/DECISIONS.md`.

- Never run a model, `next build`, Docker, Playwright browsers, a database or the tests on the laptop. Push, and let GitHub Actions do it.
- To refresh the lock file: `npm install --package-lock-only`.
- Stay free: no service that needs a card, and no call to the paid X API.
- Never commit `.env*` (except `.env.example`) and never print a key. Read secrets through `src/lib/env.ts` at request time.
- `receipts.ts`, `validate.ts`, `features.ts` and `ml/train_hook_ranker.py` are tested copies. Change one only together with its tests.
- Never show an invented number. Without a measurement the page says "Not measured yet".
- Model IDs live only in `src/lib/ai/providers.ts`.
- A schema change needs `src/lib/db/schema.ts` and a new SQL file in `drizzle/`. Only add columns in a release.
