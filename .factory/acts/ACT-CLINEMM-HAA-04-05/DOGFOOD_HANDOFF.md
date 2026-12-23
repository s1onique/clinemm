# HAA-04 — OPERATOR-OWNED DOGFOOD AND MEASUREMENT HANDOFF

This is a PROCEDURE, not an execution claim. Nothing below has been performed by this
ACT: **CURRENT_VSIX_PACKAGING=NOT_ESTABLISHED**, **VSIX_INSTALL=NOT_AUTHORIZED**,
**LIVE_QUALIFICATION=NOT_EXECUTED**, **TOKEN_OR_COST_SAVINGS=NOT_ESTABLISHED**,
**PUSH=NOT_PERFORMED**.

## 1. Build the artifact (operator-owned; build-only, no gate bypass)

1. Select the exact clean source you want to qualify. Record `git rev-parse HEAD` and
   `git rev-parse HEAD^{tree}` — an older successful build is NOT current qualification.
2. From that checkout, run the incumbent dogfood builder:

   ```sh
   python3 scripts/build-dogfood-vsix.py            # build only, no install
   # optional flags discovered in the script:
   #   --repo <path>  --output-dir <dir, default dist/dogfood>  --force
   #   --install  --install-cli <cli>  --ns-name <publisher.name>
   ```

   The `--skip-typecheck` / `--skip-vtk` bypasses were REMOVED by the native gate; leave
   the mandatory adversarial VTK qualification ENABLED (no gate bypass).
3. Record, separately from this ACT: source HEAD/tree, the build version/timestamp,
   artifact filename + path, bytes, SHA-256, and the packaging exit code.
4. Installation is **explicitly operator-owned** — only you decide to install. Record the
   installed extension identity and the observed profile separately. Do not conflate the
   built artifact with an installed or running one.
5. Until these actions actually happen, the current artifact stays READY/INSTALLED/LIVE
   = **NOT_ESTABLISHED**.

## 2. During ordinary dogfood (no additional paid inference is authorized by HAA-04-05)

Use the existing manual incident export and the existing sanitized trace. Record:

* artifact/source identity, provider/model, relevant profile/config;
* capture availability and retention, and the measurement unit;
* for representative occurrences that NATURALLY arise (normal, oversized eligible
  output, retry/refusal, compaction), inspect the actual rows in
  `cache-evidence-projection-attribution.jsonl` and `cache-evidence-summary.json`, and
  the compaction decision/dispatch trace where available.

Do **not** force a paid benchmark workload and do **not** arm private raw candidate
collection. Keep capture content-free: no prompts, tool args, paths, credentials,
digests or raw text in shared evidence.

## 3. Evaluate (what to check, from what you observed)

* per-eligible-result character cap/omission versus the canonical content — only on
  safe synthetic input;
* no dispatch of a hard-refused occurrence;
* E2 original/projected scoped measures with signed growth;
* exact preparation / task / attempt linkage;
* UNKNOWN usage distinct from zero;
* receipt population / replay;
* final representation relation and the truthful UNKNOWN;
* compaction candidate/final estimates with provenance, and no-op versus work.

Count coverage and unknown explicitly; count partial retention explicitly. A
user-visible regression, unexplained stop, false-positive association, unsafe erasure,
privacy leak, or actor/identity contradiction = preserve the incident and narrow a future
repair; do NOT auto-toggle or roll back without an operator decision.

## 4. Quantitative impact from ordinary dogfood

Compare **like-for-like**: same provider/model, same usage semantics, same input
population, same cache basis, same workload.

* Use actual provider-reported attempt totals / read / write when known; do NOT
  logically de-duplicate genuine distinct charges.
* Aggregate token-weighted cache share only where numerator, denominator and population
  are known and compatible.
* Keep estimated scoped projection changes SEPARATE from actual input tokens, auxiliary
  compaction work, latency and cost.
* No implied price or currency without an applicable exact rate/report.
* Do NOT assert causal savings from adjacent before/after, fingerprint equality, a byte
  delta, a missing cache counter, or different routes/workloads.
* Provider prompt-caching references (for context only — use the incumbent normalization
  and the actual provider receipts, never generalized assumptions):
  https://developers.openai.com/api/docs/guides/prompt-caching
* A later controlled comparative workload with explicit operator authorization can
  establish impact. **This ACT makes no token/cost savings or LIVE claim.**

## 5. Deferred non-goals (deliberately deferred, not unimplemented P0 in the accepted scope)

* mixed media / ineligible structured aggregates;
* adaptive model-window / whole-request token ceiling beyond incumbent authority;
* full provider normalization, provider-wire/cache equivalence;
* richer E3 final-prefix / supersession observation;
* general compaction factual availability / causal ROI;
* live validation and pricing.

Reopen only on concrete user need or an executed contradiction. **No HAA-05 is selected
here.**

## 6. Operator policy in force

`DOGFOOD_DEFAULT_ON_PUBLIC_STABLE_OFF` for the context-economics attribution capture
(`haa0403-context-economics-attribution-capture`, override env var
`CLINEMM_HAA_CONTEXT_ATTRIBUTION_CAPTURE`): dogfood profile default ON, stable/public/
unset/unresolved OFF, the trusted launcher-owned `CLINEMM_RUNTIME_PROFILE=dogfood` is the
sole arming authority, an explicit `=0` disable is honored and never re-armed by a later
profile default. The projection/refusal fixes (C1/C2 bounds and the compaction trace
allowlist) are incumbent core behavior and are NOT gated by that capture.
