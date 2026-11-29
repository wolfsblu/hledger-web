# Classification design

> This is the product's differentiator. It must be evaluated, explainable, and correctable — not a
> demo that produces confident nonsense.

## 1. What we are predicting

Given a new bank row:

```
date:        2026-03-14
description: SQ *BLUE BOTTLE COFFEE 1234 SEATTLE WA
amount:      -6.50 USD
source:      assets:bank:checking
```

predict the **counter-account** (the category), e.g. `expenses:food:coffee`, plus optional tags.
The source account is chosen by the user in the import mapping, so the prediction is really:
*"which account should balance this posting?"*

We also detect when the row is probably not an expense at all: an internal transfer, a credit card
payment, an ATM withdrawal, or a refund.

### Definitions

- **Source posting:** the posting on the bank/cash/credit-card account being imported.
- **Counter-posting:** the other side of the transaction. For simple transactions there is exactly
  one; for split transactions there are several.
- **Direction:** `outflow`, `inflow`, or `transfer`, normalised by the source account type and the
  sign. For an asset account, a negative amount is an outflow. For a liability (credit card), a
  positive charge is an outflow. Getting this wrong poisons the training labels.
- **Label:** the counter-account of a simple historical transaction. Splits and transfers need
  separate handling (below).

## 2. Why start with rules + merchant matching + fuzzy kNN

Three properties matter more than raw model sophistication:

1. **Precision on repeat merchants.** Most personal spending is recurring. A user with 1,000
   transactions may have only 150 distinct merchants. Exact and near-exact merchant matching covers
   the majority of future rows.
2. **Explainability.** "You categorised Blue Bottle as Coffee 14 times; this description matches"
   is trustworthy. A probability from a black box is not enough for money.
3. **Small-data performance.** Personal ledgers have hundreds to a few thousand labels, not
   millions. A simple, well-tuned learner with good features beats a large model that has no
   user-specific signal.

The pipeline is deliberately hybrid: deterministic rules for known cases, a learned merchant
mapping for repeats, fuzzy similarity for variants, and a weak fallback prior. A trained
(calibrated) model can replace the scoring layer later, using the same features and evaluation
harness.

## 3. Pipeline

```
raw CSV row
   │
   ├─ normalise description / payee / memo
   │     ├─ merchant key (for grouping and exact matching)
   │     └─ feature tokens + character n-grams (for fuzzy matching)
   │
   ├─ detect special cases
   │     ├─ internal transfer (opposite amount in another account)
   │     ├─ credit-card payment / loan payment
   │     ├─ ATM / cash withdrawal
   │     └─ refund / reversal
   │
   ├─ candidate generation
   │     ├─ user rules (highest precedence)
   │     ├─ learned merchant map (exact key)
   │     ├─ fuzzy neighbours (top-k similar historical descriptions)
   │     └─ direction/source prior (fallback)
   │
   ├─ filter by account type and direction
   │
   ├─ score + calibrate
   │
   └─ suggestion: account, confidence, evidence, alternatives
```

## 4. Merchant normalisation

Bank descriptions are noisy:

```
SQ *BLUE BOTTLE COFFEE 1234 SEATTLE WA
AMZN Mktp US*2A3B4C5D6
POS DEBIT WHOLEFDS MKT #10234
PAYPAL *STEAM GAMES
ACH DEBIT COMCAST CABLE 800-COMCAST
ZELLE PAYMENT FROM JOHN DOE
ATM WITHDRAWAL 1234 MAIN ST
CHECK #1234
```

Steps:

1. Unicode NFKC, trim, collapse whitespace, uppercase for matching (keep original for display).
2. Strip bank noise prefixes/suffixes: `POS`, `DEBIT`, `PURCHASE`, `CARD`, `VISA`, `MASTERCARD`,
   `SQ *`, `TST*`, `PAYPAL *`, `AMZN Mktp`, `ACH`, `WEB`, `RECURRING`, `AUTOPAY`, `ONLINE`,
   `PENDING`, `REF#`, `ID:`, `XXXX`, terminal IDs.
3. Remove tokens that are pure digits, dates, times, phone numbers, long alphanumeric IDs, and
   masked card numbers. Keep store numbers as a weak feature, not part of the merchant key.
4. Strip generic geography/legal suffixes (`LLC`, `INC`, `CO`, `GMBH`, `LTD`, and trailing
   city/state/ZIP patterns) conservatively. A wrong strip is worse than leaving noise in; fuzzy
   matching can tolerate noise.
5. Produce:
   - `merchant_key`: the most informative 2–3 tokens (e.g. `BLUE BOTTLE COFFEE`, `AMAZON`,
     `COMCAST CABLE`).
   - `feature_tokens`: all informative tokens for Jaccard/TF-IDF.
   - `char_ngrams`: 3–5 character shingles for typo/abbreviation tolerance.
6. Maintain a user-editable **merchant alias** table. If the user confirms that
   `AMZN Mktp US*2A3B4C5D6` and `AMAZON.COM` are the same merchant, both map to a canonical payee.
   Aliases also improve search and reporting.

Do not auto-merge merchants aggressively. Propose clusters/aliases in the UI and let the user
confirm. Incorrect merges silently corrupt the training set.

### Normalisation examples

| Raw | Merchant key | Notes |
| --- | --- | --- |
| `SQ *BLUE BOTTLE COFFEE 1234 SEATTLE WA` | `BLUE BOTTLE COFFEE` | `SQ *`, store number, city/state removed |
| `AMZN Mktp US*2A3B4C5D6` | `AMAZON` | alias dictionary + `AMZN` expansion |
| `POS DEBIT WHOLEFDS MKT #10234` | `WHOLE FOODS MARKET` | alias `WHOLEFDS` → `WHOLE FOODS` |
| `PAYPAL *STEAM GAMES` | `STEAM GAMES` | processor prefix removed |
| `ACH DEBIT COMCAST CABLE 800-COMCAST` | `COMCAST CABLE` | phone/ACH noise removed |
| `ZELLE PAYMENT FROM JOHN DOE` | `JOHN DOE` | person, likely transfer; low confidence as expense |
| `ATM WITHDRAWAL 1234 MAIN ST` | `ATM WITHDRAWAL` | special case: cash transfer |

## 5. Training set construction

Build examples from the indexed journal, not raw CSVs:

1. For each transaction, find postings on asset/liability/cash accounts (source candidates).
2. If there is exactly one source posting and one counter-posting, and the counter is not
   equity/opening/transfer, emit a labelled example.
3. If there is one source and multiple counter-postings (a split), store the distribution but do
   not use it as a single-label example in v1. The UI can mention "this merchant is often split".
4. If both sides are asset/liability accounts, treat it as a possible transfer, not an
   expense/income example.
5. Exclude transactions that are obviously not learnable: opening balances, reconciliation
   adjustments, equity movements, and user-hidden examples.

Example record:

```
description:   "SQ *BLUE BOTTLE COFFEE 1234 SEATTLE WA"
merchant_key:  "BLUE BOTTLE COFFEE"
source:        "assets:bank:checking"   (type: Asset)
direction:     "outflow"
amount:        "-6.50" USD
date:          2026-03-14
label:         "expenses:food:coffee"
```

Store the raw and normalised description, features used, and a weight. User corrections get a
higher weight (e.g. 3×) than passively observed history. A correction also updates the exact
merchant map immediately, so the next identical row is right without waiting for a retrain.

## 6. Candidate generation and scoring

### 6.1 Rules

- **User rules** (contains / regex / amount / source account / tags) are deterministic and highest
  precedence. Confidence 0.99 for an explicit user rule.
- **Imported rules** from a hledger `.csv.rules` file are deterministic but lower precedence
  (0.95), because their intent may be broader than the current import.
- **Learned rules** ("always classify Amazon as Shopping") are user-confirmed and behave like user
  rules. They can be edited and disabled.

Rules are ordered. Export them to hledger's rules syntax in the same order so the app and
`hledger import` agree. The UI has a test box: paste a description, see which rules match and why.

### 6.2 Exact merchant map

For a merchant key, collect the distribution of counter-accounts in history (with recency decay).

```
p(a | merchant) = Σ_i decay_i * weight_i * 1[label_i = a]
                  ─────────────────────────────────────
                  Σ_i decay_i * weight_i
```

- `decay_i = 0.5 ^ (ageDays / 730)` (two-year half-life) — patterns change, but not fast.
- `weight_i = 1` for history, `3` for explicit corrections.
- If the top account has share `p` and `n` supporting examples, confidence rises with both `p` and
  `n`. A single example is useful but not certain; ten consistent examples are strong.

### 6.3 Fuzzy neighbours

For descriptions that are variants of known merchants:

- Build TF-IDF vectors from feature tokens + character n-grams over historical examples.
- For each new row, score all historical examples with cosine similarity. At 10k examples this is
  cheap (< 10 ms); if it becomes a bottleneck, use Postgres `pg_trgm` candidates or an inverted
  index, then rescore in TypeScript.
- Keep the top `k` (e.g. 15) with similarity above a floor (e.g. 0.45).
- Weight each neighbour by `similarity × recency × sourceAccountMatch × amountSimilarity`.
- Aggregate votes per account. The top account's share and the best similarity determine the
  suggestion and confidence.

Amount similarity is a small factor, not the main signal:

```
amountSim = exp(-|ln(|amount| / |neighbourAmount|)|)
```

Same source account gets a small boost; different source accounts are not disqualifying (the same
merchant can appear on multiple cards).

### 6.4 Direction and account-type filtering

The candidate account must make sense for the direction:

- Outflow from an asset: `Expense`, `Liability` (debt payment), or `Asset` (transfer/investment).
- Inflow to an asset: `Revenue`, `Liability` (loan/refund), or `Asset` (transfer).
- Credit card charge (liability source, outflow): `Expense` or `Asset` (rare).
- Credit card payment (liability source, inflow): `Asset` (bank) — usually a transfer.

Use hledger's account types (`hledger accounts --types`) rather than name prefixes. If a type is
unknown, fall back to name heuristics and mark the suggestion lower confidence. Never suggest the
source account itself unless it is a transfer.

Also use a **prior** over accounts by direction/source: if the user has no merchant history,
"Groceries" is more likely than "Rent" for a small debit, but this should be low confidence and
clearly labelled as a weak guess. If the prior is weak, return `expenses:uncategorized` rather
than inventing certainty.

### 6.5 Confidence

Raw scores are not probabilities. Use a two-stage approach:

1. Compute a raw score from rules, exact match, fuzzy votes, and prior.
2. Calibrate with isotonic regression (or a small monotonic lookup table) fitted on a time-split
   validation set. Store the calibration table with the model version.

Expose three bands:

- **High** (≥ 0.85): safe to bulk-accept, still shown for review.
- **Medium** (0.60–0.85): needs a glance.
- **Low** (< 0.60): needs a decision; default account may be "uncategorized".

The exact thresholds are tuned on the evaluation set. Do not hard-code a false sense of precision.

### 6.6 Evidence

Every suggestion carries structured evidence for the UI:

```json
{
  "kind": "merchant_history",
  "merchant": "BLUE BOTTLE COFFEE",
  "examples": 14,
  "share": 0.93,
  "recent": [
    { "date": "2026-02-12", "description": "SQ *BLUE BOTTLE COFFEE 5678", "account": "expenses:food:coffee", "similarity": 0.91 }
  ],
  "rule": null
}
```

The UI renders this as a short sentence plus a details popover. No unexplained numbers.

## 7. Special cases

### Transfers

Detect a likely internal transfer before suggesting an expense:

- opposite amount (within tolerance for fees), within ±3 days (configurable), in a different
  account owned by the user;
- description hints (`TRANSFER`, `PAYMENT`, `AUTOPAY`, card issuer names);
- matching account names.

Present as: "Looks like a transfer from Checking to Savings" with the matched transaction. If
confirmed, use the transfer account and exclude it from expense learning. Credit card payments are
a special transfer between a bank account and a liability account.

### ATM / cash

Suggest `Assets:Cash` (or the user's cash account) as a transfer, not an expense. The eventual cash
spending is a separate transaction the user may never record; do not pretend to know it.

### Refunds and reversals

A positive amount from a merchant with prior expenses may be a refund. Suggest the merchant's
historical expense account but mark it as a refund, or let the user choose an income account. Do not
net refunds against expenses silently.

### Split transactions

If history shows the merchant is often split (e.g. a supermarket with groceries and household
items), a single-account suggestion is incomplete. Show the historical split distribution and let
the user create a split. v1 can suggest the dominant account with a "often split" note; full split
prediction is later.

### Ambiguous merchants

Amazon, Walmart, and PayPal can map to many categories. Prefer the most recent/frequent account
with lower confidence, and make alternatives prominent. Do not pretend high certainty.

### Income

Salary, interest, refunds, and transfers in need separate handling. Direction filtering and account
type priors help. A positive amount from an unknown payer should default to low confidence, not
"Salary".

## 8. Feedback loop

Every interaction is a label:

- **Accept** a suggestion: positive example, weight 1 (or 2 if high confidence and no change).
- **Correct** to another account: strong positive example for the chosen account, negative signal
  for the rejected one; weight 3. Update the merchant map immediately.
- **Reject / skip**: weak negative signal; do not overfit to a single skip.
- **Create rule**: explicit deterministic rule; future rows bypass the learner for that pattern.
- **Edit later** in the transaction list: same as a correction, with a link to the original
  suggestion if available.

Store `model_version` and feature snapshots so we can replay and debug. Keep an audit trail of
suggestions and decisions. The user can see and delete learned data in settings.

### Learning from edits outside the app

The journal may be edited in an editor. On resync, derive new examples from the journal and merge
them with feedback records. If a transaction's account was changed externally, treat it as a
correction but do not overwrite explicit rules. Surface a small "learning updated" notice rather
than silently changing behavior.

## 9. Cold start

With no history, the classifier cannot know the user's taxonomy. Options:

1. **Starter taxonomy.** Offer a small, editable tree (`expenses:food`, `expenses:transport`, ...)
   during onboarding. Do not force it; hledger users already have accounts.
2. **Rules first.** Let the user create a few rules for their top merchants; the app learns
   immediately.
3. **Review-first.** The first import is mostly manual; after ~50 labelled transactions,
   suggestions become useful. Set expectations in the UI instead of pretending.
4. **Optionally seed from popular merchants.** A built-in merchant→category list is locale-specific
   and often wrong. If used, it must be opt-in and clearly labelled, not silently applied.

The UX should say: "I'll start suggesting categories after you've categorised a few transactions."
That is honest and still useful.

## 10. Evaluation

This is non-negotiable. Build the harness before tuning.

### Protocol

- **Expanding-window backtest:** sort by date. For each evaluation transaction, train only on
  transactions before it (minimum training size, e.g. 50). Predict. This simulates real use and
  prevents leakage.
- **Holdout:** evaluate the most recent 20% or a rolling 3-month window. Report both.
- **Buckets:**
  - merchant seen before (≥1 example) vs unseen
  - frequency (1, 2–4, 5+ prior examples)
  - direction (outflow/inflow)
  - source account
  - amount band
  - transfer vs non-transfer
- **Metrics:**
  - top-1 accuracy
  - top-3 recall
  - coverage at high confidence and precision within that band
  - calibration (Brier score / reliability diagram)
  - automation rate in a simulated review (accept high-confidence suggestions unchanged)
  - correction rate
- **Baselines:** majority class, exact-merchant only, fuzzy-kNN only, rules only. Report the
  incremental value of each component.
- **No synthetic-only claims.** Synthetic data is for mechanics and edge cases. Accuracy claims
  require a real or realistically anonymised journal. The user can run the benchmark locally
  without sharing data.

### Provisional targets (to validate, not promises)

| Metric | Target after ~200 labelled txns |
| --- | --- |
| Top-1, seen merchant | ≥ 90% |
| Top-1, unseen merchant | ≥ 50–60% |
| Precision at high confidence | ≥ 97% |
| Top-3 recall overall | ≥ 85% |
| Rows accepted without change | ≥ 60% |
| Suggestion latency | < 50 ms/row |

If these are not met, do not ship confident automation. Improve features or narrow the claim.

## 11. Why not embeddings first

Embeddings are attractive but are the wrong first tool here:

- **The signal is lexical.** Bank descriptions are short, noisy strings. Normalisation plus
  character n-grams captures most of the variance (`STARBUCKS #1234` vs `STARBUCKS STORE 5678`).
- **The dataset is personal and small.** A pretrained general-purpose embedding does not know that
  your `AMZN Mktp` should be `expenses:shopping:household` rather than `expenses:electronics`. Your
  own history is the better signal.
- **Privacy.** Financial data should not leave your infrastructure. Hosted embedding APIs are out. Local
  models add 100–500 MB downloads, cold-start cost, native/WASM dependencies, and version drift.
- **Explainability.** "Similar to these 14 transactions" is easier to trust and debug than a
  cosine distance in a 384-dimensional space.
- **No free lunch on unseen merchants.** Embeddings can generalise semantics (UBER EATS → food),
  but only if the account taxonomy and merchant semantics align. That is an evaluation question,
  not an assumption.

### When to revisit

Run a time-split experiment after the baseline is solid:

1. Add a local embedding model (e.g. a quantised MiniLM via `transformers.js`) behind a feature
   flag.
2. Use it only as an additional candidate/feature for **unseen** merchants, not as the sole
   decision.
3. Compare top-1 and precision@high on the unseen bucket against the lexical baseline.
4. Adopt only if the gain is material and the latency/size cost is acceptable. Otherwise drop it.

LLMs are even less suitable for bulk classification: cost, privacy, latency, inconsistency, and
the risk of plausible but wrong categories. An optional "explain this suggestion" or "help me write
a rule" feature can be added later with explicit consent and redaction; it is not core.

## 12. UX contract

The classifier is a assistant, not an autopilot:

- Never write a transaction without an explicit accept/commit action.
- Show the raw bank description alongside the normalised merchant.
- Show evidence and alternatives; let the user pick with one keystroke.
- Bulk-accept high-confidence rows, but keep them reviewable and undoable.
- "Apply to all from this merchant" and "Create rule" are one click away.
- Corrections take effect immediately and say so.
- Show an accuracy/automation dashboard with real numbers, not a fake "AI confidence".
- Make it easy to disable learning or delete learned data.

## 13. Implementation map

| Concern | Work item |
| --- | --- |
| Hledger adapter, index, training examples | WI-1, WI-9 |
| Merchant normalisation, rules, fuzzy kNN, confidence | WI-9, WI-10 |
| Backtest harness and metrics | WI-0 (spike), WI-10 |
| Review UI, evidence, bulk actions | WI-11 |
| Feedback persistence, rules management, export, calibration | WI-12 |
| Optional embeddings experiment | Post-v1, only if metrics justify |
