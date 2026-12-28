# Decisions

Differences from `PROJECT_END_TO_END.md`, and why. All from 28 December 2026.

## Limits checked again
- Groq still lists 10 requests a minute, 100 a day, 8K tokens a minute and 200K a day for both `gpt-oss` models.
- OpenRouter still lists `z-ai/glm-5.3:free` with structured output.
- Not checked: Vercel, Neon and Gemini limits. Gemini shows them only inside AI Studio.

## Database
- `runs` has two more columns: `angles`, because the writing step is a separate request and needs them, and `skipped_count`, for the "no story" text.
- `evidence` has `ref` (E1, E2, ...), the short ID the AI uses in claims.
- `voice_profile` has one row with ID 1, because there is one owner.
- The first migration was written by hand, so there is no Drizzle snapshot yet. CI applies it to an in-memory Postgres (PGlite) and runs the tests on it. The next `drizzle-kit generate` will not know the first migration, so review its output.

## AI
- A write call may use 2,500 output tokens, not 1,500. Three posts, five hooks and all their claims do not fit in 1,500 together with the model's reasoning. Input is about 1,500 tokens, so a call still stays near 4,000 in total.
- Resting providers are remembered per server instance, not in the database.
- If the repair call finds no free provider, failed drafts stay blocked and good drafts survive.

## Publishing
- Only Bluesky posts can be scheduled, because X and LinkedIn need a person to press Post.
- If Bluesky sign-in fails, nothing was sent, so the claim is released and the owner can try again. Any error after the post request starts becomes `unknown`.
- An `unknown` post has two buttons at the desk: "The post is there" and "It is not there".
- On Bluesky the receipt link is the text "See the receipt", because a commit URL would use a third of the space.

## Planner
- It stops starting new work after 200 seconds. The next daily run finishes what is left before it starts new repos.

## Interface
- The highlight is a `<mark>` and the numbered gutter marker is the real `<button>`. A `<button>` around a long phrase cannot wrap over lines in browsers. Keyboard and screen reader users get the same function from the marker.
- The Content-Security-Policy allows inline scripts, because Next.js needs them on static pages. A nonce would make every page dynamic. No page uses `dangerouslySetInnerHTML`.

## Saved examples
- The commits are real and come from the owner's public repos. Claude wrote the posts while building the site, and each example says so on its page. Replace them with real runs after the AI keys are set: save the JSON of `GET /api/runs/:id` in `src/data/examples/`.
- Tests check the receipts of every example.

## Evaluation
- "Unsupported" means a number or result word that is nowhere in the evidence. Both arms are measured this way, because the baseline has no claims to check.
- Both arms use Groq only, so the model is the same.
