# ACT-CLINEMM-CQ-06-C3-C3-C1-C1-SDT02-EXECUTABLE-CAMPAIGN-RUNNER-AND-VALIDATOR-01

SDT-02 revision-safe formatter — executable composed qualification campaign +
typed semantic receipt validator. **SOURCE QUALIFICATION ONLY.**
No route registration, no accepted-index write, no CURRENT claim.
Production runtime delta: **NONE**. SDT-02 CQ registration / mandatory
activation: **NOT IN SCOPE**. Evidence label: **SYNTHETIC_REAL** (controlled
production-seam witnesses) — no LIVE or hosted claim.

## Subject and custody

| Fact | Value |
| --- | --- |
| checkout | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review` |
| origin / branch | `git@github.com:s1onique/clinemm.git` / `main` |
| entry HEAD / tree | `6de5fb256c16bc4983ac7beacb5125d5db8f5cf9` / `c17e10aa46e833e68a9f05614a68b902f7906867` |
| source qualifying subject | `5779dddc94ccf2922e70e5481509572543a26bf3` / tree `107dd17517f610ad8bc94f67693fdbeea55494b7` |
| evidence-only commit | `016d2906037dd38b4ea00bd439c709855b95825f` (descendant of the qualifying subject) |
| pinned toolchain | Dafny 4.11.0 / Z3 4.16.0 / Node v22.22.3 / Bun 1.4.4 |
| flake.lock sha256 | `28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8` |
| nixpkgs rev | `8c91a71d13451abc40eb9dae8910f972f979852f` |

Entry baseline (recorded once): strict freshness-status for
`vtk-kernel.renewal-budget`, `espc02.epistemic-progress-authority`,
`sdt05.exact-content-search` → exit 0, 3/3 CURRENT; `ci-qualification --mode
check --ref HEAD` → exit 0, proofInvocations 0, publicationCount 0.

## What was delivered

1. `tools/formal-verification/verification/sdt02.composed.roster.ts` —
   generated-and-committed canonical deterministic whole-file path+role roster
   (770 individual tracked files; no wildcard or folder binding), the 18
   value-import closure entry points, and the exact 93-title witness roster
   derived from committed source.
2. `tools/formal-verification/verification/sdt02.composed.campaign.ts` —
   the executable composed campaign: family identity, fixed four-phase roster
   (`MODEL_VERIFY_AUDIT`, `ORACLE_GENERATION`, `CORRESPONDENCE_WITNESS`,
   `ADVERSE`), fail-closed derived `FINAL_COMPOSED_QUALIFICATION`, CLI admission
   (`--ref <40-hex> --out-dir <fresh ACT-owned dir>`), confined output refusal,
   pinned toolchain probe, frozen-custody verification with typed
   historical-production supersession, real value-import closure completeness,
   and the four phase adapters.
3. `tools/formal-verification/status/sdt02.composed.receipt.ts` — the independent
   typed semantic receipt validator with typed reason codes, source-owned
   artifact/command populations, independent semantic re-parse of every artifact
   and derived FINAL.
4. Focused tests: `sdt02.composed.campaign.test.ts` (23 pass / 0 fail) and
   `sdt02.composed.receipt.test.ts` (14 pass / 0 fail), including
   self-consistent re-bound semantic corruption refusals.
5. This ACT's confined evidence root: the genuine campaign receipt, 49 bound
   artifacts, the independent validation adapter and its results.

## Genuine qualifying campaign (actual execution)

Command (pinned nix shell, invocation-scoped `XDG_CACHE_HOME`, `FORCE_COLOR` /
`NO_COLOR` unset, `--ref <SOURCE_HEAD> --out-dir <ACT evidence>/campaign`):

```
env -u FORCE_COLOR -u NO_COLOR XDG_CACHE_HOME="$CACHE" PATH="$HOME/.bun/bin:$PATH" \
  nix develop --offline path:./tools/formal-verification --command \
  "$HOME/.bun/bin/bun" tools/formal-verification/verification/sdt02.composed.campaign.ts \
  --ref 5779dddc94ccf2922e70e5481509572543a26bf3 \
  --out-dir .factory/evidence/ACT-CLINEMM-CQ-06-C3-C3-C1-C1-SDT02-EXECUTABLE-CAMPAIGN-RUNNER-AND-VALIDATOR-01/campaign
```

Result: **exit 0**, `COMPOSED_PASS`, phases
`MODEL_VERIFY_AUDIT:PASS ORACLE_GENERATION:PASS CORRESPONDENCE_WITNESS:PASS ADVERSE:PASS`,
`final=PASS`, `reasons=0`, `executionCount=38`
(10 verify + 10 audit + 5 oracle runs + 1 witness suite + 12 adverse controls).
Receipt: `.factory/evidence/<ACT>/campaign/campaign-receipt.json`
sha256 `2ee91bea98f1708aa3cb05ffcd1f1f70624be2f330eb5b6be19b12517a43eb6d`.

### MODEL_VERIFY_AUDIT (ten proof inputs, verify AND audit)

| file | verified | errors | audit findings |
| --- | --- | --- | --- |
| sdt02c1.revision-conditional-editor-mutation.dfy | 43 | 0 | 0 |
| sdt02c1.correspondence-harness.dfy | 3 | 0 | 0 |
| sdt02c1c1.revision-conditional-lifecycle.dfy | 75 | 0 | 0 |
| sdt02c1c1.correspondence-harness.dfy | 3 | 0 | 0 |
| sdt02c1c2.revision-conditional-source-closure.dfy | 40 | 0 | 0 |
| sdt02c1c2.correspondence-harness.dfy | 1 | 0 | 0 |
| sdt02c2.native-formatter-composition.dfy | 34 | 0 | 0 |
| sdt02c2.correspondence-harness.dfy | 1 | 0 | 0 |
| sdt02c2c1.registered-formatter-lifecycle.dfy | 44 | 0 | 0 |
| sdt02c2c1.correspondence-harness.dfy | 1 | 0 | 0 |

### ORACLE_GENERATION (five freshly regenerated populations vs frozen anchors)

| tag | rows | normalized sha256 (anchor == fresh) | lineage disposition |
| --- | --- | --- | --- |
| c1 | 98 | `ef3f3ad1b52df8f4e7d94dd9d9b97795410b1b16bb5fbfc3c350750dedb48025` | HISTORICAL_LAYER_CONSERVED_REQUALIFIED |
| c1c1 | 117 | `24409464963df91cebe3591ac9c68ebb683b89a168ef9b7adc6690a65747c41a` | HISTORICAL_LAYER_CONSERVED_REQUALIFIED |
| c1c2 | 24 | `403525f3a2a7ce032b46f455716f76f52b1221659265957b082ecce8265f63a4` | HISTORICAL_LAYER_CONSERVED_REQUALIFIED |
| c2 | 22 | `14ec4258f5523f130d4e6cf3915dcbf16152bb83b994abb2e9d541f4dcc4ed14` | CURRENT_C2_LAYER_NORMATIVE |
| final | 32 | `638cb78c90d314387c4c1e736f872048985a4d32689c6fb6ea2fc17a02e47fff` | CURRENT_FINAL_NORMATIVE_CORRESPONDENCE |

Zero missing / extra / duplicate / mismatch rows on every population. The fresh
final 32-row oracle (`fresh-final-oracle.rows.txt`) is handed to the witness
suite through `SDT02C2C1_ORACLE_FILE`; an absent fresh oracle refuses the phase
instead of letting the witness fall back to its frozen default.

### CORRESPONDENCE_WITNESS (six real files, 93 named tests)

`revision-conditional-editor-mutation.test.ts` (41),
`native-document-formatter.test.ts` (16),
`sdt02c2c1c1.final-correspondence.witness.test.ts` (2),
`sdt02c2c1c1.registered-composition.witness.test.ts` (9),
`sdt02c2c1.registered-formatter-lifecycle.test.ts` (20),
`sdt02c2c1c1.final-approval-authority.witness.test.ts` (5) → 93 passed,
0 failed / pending / todo / foreign / renamed / duplicate. The corrected SCOPE
witness title is conserved. Q1 actual approval producer → grant store →
registered formatter → native host → guarded editor path; Q2 the final 32 rows
compared with real production-seam results.

### ADVERSE (twelve isolated semantic negative controls)

Six tracked scripts (`CORRESPONDENCE_MISMATCH_DETECTED`,
`TEMPORAL_BOUNDARY_MISMATCH_DETECTED`, `LIFECYCLE_CARDINALITY_MISMATCH_DETECTED`,
`AUTHORITY_BINDING_MISMATCH_DETECTED`,
`DEFAULT_REGISTRY_DISCONNECT_MISMATCH_DETECTED`,
`REPLAY_RECAPTURE_MISMATCH_DETECTED`) and six frozen historical copies
(`NEGATIVE_CONTROL_DISCRIMINATED: …` ×3,
`NEGATIVE_CONTROL_N_FAILED_AS_EXPECTED (mutation detected)` ×3). Each exited 1
with its precise marker on the declared stream, no
`NEGATIVE_CONTROL_NOT_DISCRIMINATING`, no exception class, no `Bun v` launcher
noise. Frozen scripts keep their isolated historical-copy lineage label
separately from the tracked production-seam controls.

## Independent validation (never the runner's own verdict)

`independent-validator.ts` feeds the real receipt + actual artifact bytes to the
typed validator in two views and runs temp-copy tamper controls (sealed raw bytes
are never edited):

| control | result |
| --- | --- |
| WORKTREE_REAL_RECEIPT | acceptanceValid true, 0 reasons, 49 artifacts |
| COMMITTED_REAL_RECEIPT (`git show 016d2906:…`) | acceptanceValid true, 0 reasons, 49 artifacts |
| TAMPER_CHANGED_DIGEST | refused — `ARTIFACT_DIGEST_MISMATCH` |
| TAMPER_SELF_CONSISTENT_SEMANTIC_VERIFY_COUNT | refused — `VERIFY_COUNT_MISMATCH` |
| TAMPER_SELF_CONSISTENT_SEMANTIC_ORACLE | refused — `ORACLE_NORMALIZED_DIGEST` |
| TAMPER_SELF_CONSISTENT_SEMANTIC_WITNESS | refused — `WITNESS_TEST_NOT_PASSED` |

## Frozen predecessor custody

All seven sealed SDT-02 evidence roots verify on their recorded manifests
(17 / 26 / 27 / 30 / 1 / 9 / 11 entries). The C1 root records exactly two
repo-relative PRODUCTION entries whose current bytes differ because later ACTs
legitimately superseded them
(`apps/vscode/src/sdk/revision-conditional-editor-mutation.ts` and its test);
they are typed `HISTORICAL_PRODUCTION_BYTES_SUPERSEDED`, never a custody failure
and never a silent pass.

## Final gates (exact committed identity)

* strict freshness-status, 3/3 required subjects → **CURRENT**, exit 0
  (no fourth member, no new route);
* `ci-qualification --mode check --ref HEAD` → exit 0,
  proofInvocations 0, publicationCount 0;
* `check-repository-hygiene.ts` → exit 0 (26913 tracked paths);
* `apps/vscode` `tsc --noEmit` (extension typecheck) → exit 0.

## Honest limitations

* Evidence class is SYNTHETIC_REAL over controlled production seams; no LIVE or
  hosted claim is made.
* Full active cohort census remains incomplete; only the three mandatory
  members were required and observed CURRENT.
* Source-only receipt: it is not an accepted-index entry and not CURRENT; a
  successor ACT still has to enroll the family and activate the fourth member.
* The receipt records THIS invocation's write identity; a future authorized
  successor owns its own evidence root without mutating this receipt.
