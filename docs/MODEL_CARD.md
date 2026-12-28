# Model card: hook signal

## Status
**Not measured yet in this repository.** The three result files (`ml/hook_model.json`, `ml/hook_metrics.json`, `ml/hook_parity.json`) are added after the Kaggle run. Read the accuracy in `ml/hook_metrics.json` or on the `/evals` page, never in this text.

## What it does
It compares short openings for one story. Training question: of two Hacker News titles from the same 6-hour slot, which one reached 20 points or more while the other stayed at 3 or fewer?

## Data
[open-index/hacker-news](https://huggingface.co/datasets/open-index/hacker-news), licence ODC-BY.
- Training: September 2024 to August 2025. Choice of settings: September 2025. Test: October 2025.
- Months in 2026 are not used. The dataset stored their scores soon after posting, so the labels would be wrong. The code stops when a month looks unsettled.

## Method
Logistic regression on 14 readable style signals plus hashed words and word pairs. The app runs it as plain TypeScript. A CI test compares it with Python on every row of `hook_parity.json`.

## Results
The test month is compared with a random choice, with "shorter title wins" and with the style signals alone. The files hold the numbers and a 95% interval.

## Limits
- Most of the gain is expected to come from words, which mostly means topic. Compare "style features only" with the full model.
- It learned from Hacker News titles. It does not predict reach on X, Bluesky or LinkedIn.
- Comparing openings for the same story is a different task from the one it was tested on. **That use has not been validated.**
- It learned from English titles.
