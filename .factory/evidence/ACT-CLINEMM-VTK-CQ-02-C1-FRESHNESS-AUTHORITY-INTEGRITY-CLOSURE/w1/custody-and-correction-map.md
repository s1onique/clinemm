# W1 — Admission, custody and semantic correction map

## W0 admission/custody (re-verified before each write phase)

| Fact | Observed |
| --- | --- |
| Canonical physical root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` (no symlink) |
| origin | `s1onique/clinemm` |
| branch | `main` |
| ENTRY_HEAD | `3c4a4124b16817e3717aad8bb25703fb7d6b4825` |
| ENTRY_TREE | `b10ccf652e3c3a1f19058d57caa0cc64a8a88ed2` |
| Active git operation | none |
| Protected stash | `stash@{0}` (`SEP01-baseline-vscode`) untouched |
| Foreign residue | `tools/formal-verification/verification/harness_vtk05_correspondence-py/` — untracked, foreign, never entered or cleaned |
| Predecessor evidence | CQ-01/CQ-02 evidence untouched (byte-identical; no writes) |

All edited/generated targets are inside the canonical root or an in-memory
(isolated) fixture. No symlink redirection, no ambiguous roots.

### CQ-02 final lineage note

`9ffd3678c3f4e586a499c71632e3bfcb546ae8fd` (CQ-02 final HEAD) is not an
ancestor of the ENTRY_HEAD (lineage diverged; content-equivalent commits are
present on the current branch). No new artificial ancestry floor was imposed.

## F1 — Required toolchain and environment identity

- `registrations.ts` declares the single selected qualification environment
  (`pinned-nix-flake:tools/formal-verification/flake.lock`) and its
  repository-pinned identity requirements: `GATE_PINNED_DAFNY_VERSION` 4.11.0,
  `GATE_PINNED_SOLVER_KIND` `z3`, `GATE_PINNED_SOLVER_VERSION` 4.16.0,
  `GATE_PINNED_NODE_MAJOR` 22, lemmascript pin from the gate `package.json`.
- `freshness-status.ts` `evaluateToolchain` observes each load-bearing identity
  separately (dafny, solver kind+version, pinned environment rev, `flake.lock`
  whole-file digest, node major, lemmascript). An unavailable / unrecorded /
  invalid value is `INCOMPLETE`, never `NOT_APPLICABLE` by accident and never
  `MATCHED`. `UNESTABLISHED_TOOL_VALUES` (`unrecorded`, `unavailable`,
  `unresolved`, …) never establish completeness.
- `gate/vtk-qualify.ts` now OBSERVES the solver identity by executing the
  candidate binary (`observeSolverIdentity()`); the environment variable
  `VTK_Z3_VERSION` is recorded only as `declared_env_version_context_only`, never
  promoted into effective identity. The receipt carries
  `effective_tool_identities.solver.{kind,version,observation}`.
- Declared pin vs observed execution vs selected host environment vs historical
  host path stay distinct (`historical_tool_path` is `NOT_APPLICABLE`; a path
  relocation is not semantic drift).

## F2 — Accepted receipt and evidence integrity

- Strict `parseGateKernelReceipt`: duplicate-scope rejection, exact act-id token
  correspondence (a coarse substring is not subject binding), schema and
  fingerprint allow-lists (`vtk-gate-receipt-v2`, `sha256-whole-file-v1`),
  malformed-digest rejection (`RECEIPT_INPUT_DIGEST_MALFORMED`), per-scope
  required results (incl. BWA correspondence for v2), and an explicit
  `SCOPED_*`-declared composition exclusion recorded (never inferred as
  qualified) while an unexplained skip/failure is rejected.
- Strict `parseGateTargetReceipt`: duplicate/conflicting key and binding
  rejection, malformed digest rejection.
- `parseManifestReceipt`: binds the companion acceptance evidence (terminal
  report + verification log) to the manifest's own `EVIDENCE-FILE-HASHES`
  section (`ACCEPTANCE_EVIDENCE_INTEGRITY_MISMATCH` when tampered).

## F3 — Immutable registration/subject correspondence

- `evaluatePolicyCorrespondence` compares the live policy source digests
  (`STATUS_POLICY_SOURCE_PATHS`: status/freshness-status.ts,
  status/registrations.ts, gate/kernels.ts) to the evaluated snapshot. When they
  differ (e.g. a historical `--ref` with today's roster) the authority DECLINES
  every applicability claim (`REGISTRATION_POLICY_SNAPSHOT_MISMATCH` →
  `UNKNOWN`). No historical registration code is interpreted or executed.

## F4 — Readiness semantics

- `ReadinessStatus` = `REGISTERED | BLOCKED | UNKNOWN`, judged only by the
  registered requalification entry and committed prerequisites
  (`basis: COMMITTED_REGISTRATION_PREREQUISITES`). `executionReadiness` is
  always `NOT_ESTABLISHED` with reason
  `SELECTED_ENVIRONMENT_EXECUTION_NOT_ESTABLISHED`. A read-only check can never
  establish that the selected environment resolves or executes.

## F5 — Deterministic acceptance-receipt selection

- Repository-owned `tools/formal-verification/status/accepted-receipts.index.json`
  (`cq02c1-accepted-receipts-index-v1`), read from the EVALUATED SNAPSHOT.
- Selection binds exact subject, declared scope, required scopes, whole-file
  receipt sha256, input-closure fingerprint (`inputClosureFingerprint`) and
  acceptance state. Absent/rejected/ambiguous/identity-mismatched entries are
  REFUSED with typed reasons; no timestamp, no lexicographic newest-file, no
  generic PASS-based selection. Historical receipts stay byte-identical.

## Commit chain

| Commit | Role |
| --- | --- |
| `2e7527eb5357c3f3ee02de75b055579714e729ed` | F1–F5 source + tests + README |
| `1962c3c8669fc579b16081b20d0dd175aeeaef67` | C1-03 assertion conservation |
| `4ac1f54ee4d54096d5dbde998fb697426da26a78` | F2 scoped-composition exclusion recorded |
| `56ed97478cfc0a2a56cb1973c44075e720e795a1` | **SUBJECT** (F2 legacy settled composition accepted) — qualified |
| `e6226d64dcd3988bc95c1b291a566afadeb26ad3` | Evidence-only publication (genuine receipt + accepted index) |
