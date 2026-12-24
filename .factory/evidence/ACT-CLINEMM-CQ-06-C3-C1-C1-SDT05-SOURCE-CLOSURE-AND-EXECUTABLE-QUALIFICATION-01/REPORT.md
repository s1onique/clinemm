# ACT-CLINEMM-CQ-06-C3-C1-C1-SDT05-SOURCE-CLOSURE-AND-EXECUTABLE-QUALIFICATION-01

Closes the demonstrated SDT-05 composed-campaign source-roster defect, executes the
existing composed campaign once at a clean committed subject and independently
validates the actual receipt. **SOURCE QUALIFICATION ONLY** — no accepted-index
entry, no CQ CURRENT, no transport enrollment, no mandatory activation.

## W1 — measured source-closure defect and bounded repair

RED (reproduced on the load-bearing seam at entry HEAD `d3d2575f3` / tree
`eec318380`): canonical roster 46, value-import closure 130, **108 absent closure
members**, descriptor guard 0 failures. The absent paths were the newly integrated
Git-history inspection modules plus the conservative value-import closure of the
shared SDK barrels (`@cline/shared`, `@cline/agents`, `@cline/llms`, `@cline/core`).

Repair (commit `c29bf29d3e94b2d1d7d72642f9a5399449e84950` / tree
`3b0cad76149e2512be458cda4569eceaabe1dacf`): completed the existing explicit
canonical roster with the 108 actually required paths and accurate role metadata in
deterministic order — `production-seam:git-history-inspection{,-decision}` for the
two production modules, `value-import:shared-sdk` for the conservatively discovered
shared-SDK closure. No weakening, no blacklist, no second roster, no change to the
bounded import walker. Closure membership is recorded as closure membership only:
these are **not** independent formal theorems and are not claimed to be directly
exercised.

Conserved: `SDT05_COMPOSED_ACT_ID`, schema, subject id, scope, phase roster.
Rebound to this ACT: `SDT05_EXECUTION_OWNER_ACT_ID`, `SDT05_COMPOSED_EVIDENCE_ROOT`
(the validator derives both from that same source).

Added load-bearing regression: real-repo closure completeness zero with canonical
roster + uniqueness, plus omission and duplicate discriminators that must refuse
(exercised through an optional controlled-roster parameter whose default remains
the canonical roster).

GREEN: roster **154**, closure **130**, missing **0**, descriptor failures `[]`;
21 focused tests pass (20 conserved + 1 new).

## W2 — one qualifying invocation (attempt 1)

Pinned offline shell `nix develop --offline path:./tools/formal-verification`,
invocation-owned `XDG_CACHE_HOME`, explicit bun path, `FORCE_COLOR`/`NO_COLOR`
unset. Measured identity: Dafny 4.11.0, Z3 4.16.0, Node v22.22.3, Bun 1.4.4,
flake.lock SHA256 `28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8`.

`CAMPAIGN_EXIT=0` — nine child commands (5 models × verify+audit), 48 oracle rows
across 3 drivers (22+16+10), 123 named witnesses across the six fixed files,
9 isolated adverse discriminators, 23 child commands in total.

`phases=MODEL_VERIFY_AUDIT:PASS ORACLE_GENERATION:PASS CORRESPONDENCE_WITNESS:PASS
ADVERSE:PASS`, `final=PASS`, `verdict=COMPOSED_PASS reasons=0`.

Frozen predecessor custody verified on all three SDT-05 roots (10/16/20 manifest
entries, zero failures). Evidence label `SYNTHETIC_REAL` (real scoped
production-seam execution, not LIVE).

## W3 — independent validation of the actual receipt

`campaign/campaign-receipt.json` sha256
`afcd05932c05e75016d0a7ef85f9c5cf5c500649c2a68c9605f9e4b0cad828c0`.

`validation/validate-receipt.ts` is a narrow ACT-local adapter around the incumbent
`parseSdt05ComposedReceipt`, driven by real Git-object provenance (`git rev-parse` /
`git cat-file` on the exact execution commit — an absent commit resolves to `null`,
never falling back to the evaluated HEAD) and real confined artifact bytes (regular
files only, no traversal or symlink escape).

Result (`validation/validation-result.json`): `parseError null`,
`acceptanceValid true`, `acceptanceReasons []`, execution commit/tree
`c29bf29d3e94b2d1d7d72642f9a5399449e84950` / `3b0cad76149e2512be458cda4569eceaabe1dacf`,
`artifactCount 31`, recorded inputs 154 with an independently recomputed fingerprint
`75fb256030d66d8c6ec1429131d6b2c32b8839a1764c2963efd7f0f65f49e279`.

Controlled tamper refusals (disposable views; sealed artifact untouched):
`TAMPER_BYTES_STALE_DIGEST` → `SDT05_ARTIFACT_DIGEST_MISMATCH` +
`SDT05_ADVERSE_MISMATCH_MARKER_ABSENT`; `TAMPER_BYTES_SELF_CONSISTENT_DIGEST` →
`SDT05_ADVERSE_MISMATCH_MARKER_ABSENT`.

`acceptanceValid` here means candidate content/provenance validity only.

## Scope and limitations

- No production runtime delta; no accepted-index change; no CQ CURRENT claim.
- The full active proof-coverage census remains incomplete — this ACT adds one
  qualifying composed campaign, not general proof coverage.
- `run/attempt-1.campaign.log` is the exact stdout/stderr of the qualifying
  invocation; it is the only attempt made.
