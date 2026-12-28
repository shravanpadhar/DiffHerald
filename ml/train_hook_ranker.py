# DiffHerald hook ranker. CPU only. Kaggle: Settings > Internet ON, Accelerator None.
import json, os, re, time, urllib.error, urllib.request
import numpy as np, pandas as pd
from scipy import sparse
from sklearn.linear_model import LogisticRegression

SEED, BUCKETS = 42, 2 ** 14
TRAIN = [f"2024-{m:02d}" for m in range(9, 13)] + [f"2025-{m:02d}" for m in range(1, 9)]
VALID, TEST = ["2025-09"], ["2025-10"]          # later months only: no time leakage
# Do NOT use 2026 months: this dataset stores their scores minutes after posting.
OUT = "/kaggle/working" if os.path.isdir("/kaggle/working") else "."
BASE = "https://huggingface.co/datasets/open-index/hacker-news/resolve/main/data"
rng = np.random.default_rng(SEED)

# ---------- features: must match src/lib/hooks/features.ts exactly ----------
HYPE = {"revolutionary", "excited", "thrilled", "amazing", "incredible", "ultimate",
        "game", "changer", "insane", "unleash", "seamless", "supercharge"}
FIRST = {"i", "my", "we", "our"}
SECOND = {"you", "your"}
NEG = {"not", "no", "never", "without", "stop", "don", "isn", "won"}
DENSE = ["words", "chars", "has_digit", "starts_digit", "question", "colon", "how_why",
         "first_person", "second_person", "negation", "hype", "avg_word_len", "comma", "quote"]

def clean(t):
    t = re.sub(r"^(show|ask|tell|launch) hn\s*[:\-]?\s*", "", t.strip(), flags=re.I)
    t = re.sub(r"[\(\[][^\)\]]{1,12}[\)\]]\s*$", "", t)     # (2019), [pdf], [video]
    return t.strip()

def tokens(t):
    return re.findall(r"[a-z0-9]+", t.lower())

def fnv1a(s):
    h = 2166136261
    for b in s.encode("ascii"):
        h = ((h ^ b) * 16777619) & 0xFFFFFFFF
    return h

def dense(t):
    w = tokens(t); n = len(w)
    return [min(n, 30) / 10, min(len(t), 280) / 100, float(any(c in "0123456789" for c in t)),
            float(t[:1] in tuple("0123456789")), float("?" in t), float(":" in t),
            float(n > 0 and w[0] in ("how", "why")), float(any(x in FIRST for x in w)),
            float(any(x in SECOND for x in w)), float(any(x in NEG for x in w)),
            float(any(x in HYPE for x in w)), sum(map(len, w)) / n / 5 if n else 0.0,
            float("," in t), float('"' in t or "\u201c" in t)]

def buckets(t):
    w = tokens(t)
    return sorted({fnv1a(g) % BUCKETS for g in w + [a + " " + b for a, b in zip(w, w[1:])]})

# ---------- data ----------
def fetch(url, path):
    for attempt in range(6):
        try:
            urllib.request.urlretrieve(url, path + ".part")
            os.replace(path + ".part", path); time.sleep(3); return
        except urllib.error.HTTPError as e:
            if e.code != 429 or attempt == 5: raise
            wait = e.headers.get("Retry-After", "")
            wait = int(wait) if wait.isdigit() else 60 * (attempt + 1)
            print("rate limited, waiting", wait, "s"); time.sleep(wait)

def load(months):
    parts = []
    for m in months:
        f = f"/tmp/hn-{m}.parquet"            # cache outside the notebook output
        if not os.path.exists(f):
            fetch(f"{BASE}/{m[:4]}/{m}.parquet", f)
        d = pd.read_parquet(f, columns=["type", "deleted", "dead", "time", "title", "score"])
        d = d[(d.type == 1) & (d.deleted == 0) & (d.dead == 0) & d.title.notna()]
        share = (d.score >= 20).mean()          # settled months sit near 0.11 to 0.14
        assert share > 0.08, f"{m}: scores look unsettled ({share:.3f}); use an older month"
        parts.append(d[["time", "title", "score"]])
    d = pd.concat(parts, ignore_index=True)
    d["title"] = d.title.map(clean)
    d = d[d.title.str.len() >= 10].drop_duplicates("title")
    d["slot"] = pd.to_datetime(d.time).dt.floor("6h")
    return d

def make_pairs(d):
    """Winner and loser from the same 6-hour slot. Each story is used at most once."""
    A, B = [], []
    for _, g in d.groupby("slot"):
        hi = g[g.score >= 20].title.to_numpy(); lo = g[g.score <= 3].title.to_numpy()
        k = min(len(hi), len(lo))
        if k:
            A += list(rng.permutation(hi)[:k]); B += list(rng.permutation(lo)[:k])
    return A, B

def hashed(ts):
    r, c = [], []
    for i, t in enumerate(ts):
        b = buckets(t); r += [i] * len(b); c += b
    return sparse.csr_matrix((np.ones(len(r)), (r, c)), shape=(len(ts), BUCKETS))

def matrix(ts):
    return sparse.hstack([sparse.csr_matrix(np.array([dense(t) for t in ts])), hashed(ts)]).tocsr()

def fit(D, C):                                  # D = winner minus loser
    s = rng.choice([-1.0, 1.0], D.shape[0])     # random sign so both classes exist
    return LogisticRegression(C=C, fit_intercept=False, max_iter=500).fit(
        sparse.diags(s) @ D, s > 0).coef_[0]

def acc(margin):                                # ties count as half
    return float(np.mean(margin > 0) + 0.5 * np.mean(margin == 0))

def ci(margin, n=1000):
    v = (margin > 0) + 0.5 * (margin == 0)
    b = [v[rng.integers(0, len(v), len(v))].mean() for _ in range(n)]
    return [round(float(x), 4) for x in np.percentile(b, [2.5, 97.5])]

P = {k: make_pairs(load(m)) for k, m in dict(train=TRAIN, valid=VALID, test=TEST).items()}
D = {k: (matrix(a) - matrix(b)).tocsr() for k, (a, b) in P.items()}
print({k: v.shape[0] for k, v in D.items()})

best = max(((acc(D["valid"] @ fit(D["train"], c)), c) for c in (0.003, 0.01, 0.03, 0.1, 0.3)))
C = best[1]
w = np.round(fit(D["train"], C), 4)
nd = len(DENSE)
m_full = D["test"] @ w
w_d = fit(D["train"][:, :nd], 1.0)
m_dense = D["test"][:, :nd] @ w_d
m_len = -np.asarray(D["test"][:, 1].todense()).ravel()

metrics = {
    "task": "pick the higher-scoring of two HN titles from the same 6-hour slot",
    "pairs": {k: int(v.shape[0]) for k, v in D.items()}, "C": C, "valid_acc": round(best[0], 4),
    "test": {"random": 0.5, "shorter_title_wins": round(acc(m_len), 4),
             "style_features_only": round(acc(m_dense), 4), "full_model": round(acc(m_full), 4),
             "full_model_ci95": ci(m_full)}}
print(json.dumps(metrics, indent=2))

# reference scores let the web app show a percentile instead of a raw number
ref = matrix(P["test"][0] + P["test"][1]) @ w
model = {"version": 1, "buckets": BUCKETS, "dense_names": DENSE,
         "dense": [float(x) for x in w[:nd]],
         "hashed": {str(i): float(x) for i, x in enumerate(w[nd:]) if x != 0},
         "percentiles": [round(float(x), 4) for x in np.percentile(ref, range(101))]}
json.dump(model, open(f"{OUT}/hook_model.json", "w"), separators=(",", ":"))
json.dump(metrics, open(f"{OUT}/hook_metrics.json", "w"), indent=2)
cases = ["I cut our CI from 14 minutes to 3 with one cache key", "Excited to share our new release!",
         "Why does my parser fail?", "\u201cHello\u201d caf\u00e9 \U0001F680 v2.0: 30% faster, no config", "", "ok"]
json.dump([{"text": t, "score": float((matrix([t]) @ w)[0])} for t in cases + P["test"][0][:50]],
          open(f"{OUT}/hook_parity.json", "w"), indent=1)
print("saved", os.path.getsize(f"{OUT}/hook_model.json") // 1024, "KB")
