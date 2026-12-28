# DiffHerald

**Posts with receipts.** Paste a public GitHub repo and get posts for X, Bluesky and LinkedIn. Every claim links to the commit, release or pull request that proves it.

Live link: not deployed yet.

## How receipts work

1. The app reads recent commits, releases and merged pull requests. It removes bots, noise and anything that looks like a secret.
2. An AI model writes the posts. For each claim it must give the exact words in the post, the source, and an exact quote from that source.
3. Plain code checks every quote. A number or a result word such as "faster" or "users" must be in the quote. If not, the model gets one chance to fix it. After that the draft is blocked.
4. A person approves every post before it is published.

**Limit:** the checker proves that a quote exists and that its numbers and result words match. It cannot prove that a sentence uses the quote with the right meaning, or that the commit message is true.

## Results

Not measured yet. The numbers will come from `ml/hook_metrics.json` and `eval/results.json`, and the `/evals` page shows them.

## Architecture

```mermaid
flowchart LR
  UI[Next.js on Vercel] --> RUN[Run steps]
  MCP[MCP clients] --> RUN
  CRON[Daily planner] --> RUN
  RUN --> GH[GitHub API]
  RUN --> AI[Groq, then Gemini, then OpenRouter]
  AI --> CHECK[Receipt checker]
  CHECK --> DB[(Neon Postgres)]
  DB --> DESK[Owner desk]
  DESK --> BS[Bluesky]
  DESK --> X[X and LinkedIn composers]
```

## Run your own

Section 10 of `PROJECT_END_TO_END.md` explains where each key comes from. No service needs a card.

1. Import the repo in Vercel and add the variables from `.env.example`.
2. In GitHub, add the Actions secrets `DATABASE_URL` and `CRON_SECRET`, and the variable `SITE_URL`.
3. Start the **Migrate database** workflow, then open `/api/health`.
4. Run `ml/train_hook_ranker.py` in a Kaggle notebook and add its three JSON files to `ml/` in one commit.
5. Start the **Evaluation** workflow with 2 cases, then with 30. Fill in `labels.csv`, run `npx tsx eval/add-labels.ts`, and commit `eval/results.json`.

Use it from Claude Code:

```bash
claude mcp add --transport http diffherald https://YOUR-SITE.vercel.app/api/mcp --header "Authorization: Bearer YOUR_MCP_TOKEN"
```

## Limits

- Public repos only. Free AI services may use what they receive.
- The demo has 20 live runs a day. Saved examples always work.
- X has no free API, so the app opens X's own composer and you press Post.
- Scheduled posts go out around the chosen time, not at the exact minute.

## Credits

- Inspired by [x-agent-kit](https://github.com/karthikrshet/x-agent-kit) (MIT, © 2026 Karthik Rajesh Shet). DiffHerald is a separate codebase.
- Hook model data: [open-index/hacker-news](https://huggingface.co/datasets/open-index/hacker-news), ODC-BY.
- Evaluation cases quote public commit messages. Each file in `eval/cases` names its source and licence.

MIT licence.
