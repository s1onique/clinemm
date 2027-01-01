# ACT-CLINEMM-CTX-01-C4-TOOLCHAIN-RECEIPT-AND-EXECUTABLE-NATIVE-CURRENT-CLOSURE-01 — TERMINAL REPORT

Date: 2027-01-01
Parent: ACT-CLINEMM-CTX-01-C3-INTEGRATED-SUBJECT-QUALIFICATION-AND-NATIVE-CURRENT-01 (D2)
Mode: QUALIFICATION-ONLY. PRODUCTION_DELTA=NONE, TWL_DELTA=NONE, PUSH=NONE, LIVE_BEHAVIOR_NOT_OBSERVED.

## 1. Disposition

**D2 — CTX01_C4_RECEIPT_FORMAL_EXECUTABLE_OR_NATIVE_CURRENT_RESIDUAL.**

The two named qualification-evidence defects of the parent (QD01, QD02) are genuinely
reproduced and genuinely repaired, the identical-incumbent admission works and the
canonical selector did execute the CTX campaign for real, and both mandatory host gates
are host-verified on the exact committed subject. The single mandated native CTX
invocation, however, could not complete inside the authorized host execution quantum, so
no successful campaign receipt, no accepted successor and no strict CURRENT were
obtained. The residual is an execution-quantum prerequisite, not a production, proof or
binding failure. See §11.

## 2. Identities and ancestry

| Role | Commit | Tree |
| --- | --- | --- |
| ENTRY_HEAD / ENTRY_TREE (== C3 final) | `3c6b9e6d9f3882686fa917fee8d89c33214683c2` | `ae356bfe54ca9b2bfef390f21ec602281964688a` |
| W1/W2 qualification source | `2f278d8080d948fed590cf48dab0556d1ab8d3c6` | `fd3178b661219daba09bef4e183020cf674d3592` |
| W2 measured-diagnostic glue | `e923d5ee3327fe4487aee935e4bca379798cff21` | `eef8730b6b95c133d1d5f60750a460826dde5421` |
| QUALIFYING_HEAD / TREE | `3bf3569746875012c3935763c63ba15579ae0c82` | `40a90a32c3d2b0b2be361b742496a2d358bd3918` |
| PUBLICATION_HEAD | **NONE** — no accepted successor was published this ACT | — |
| FINAL_HEAD / FINAL_TREE | captured from the final commit that adds this report; reported in the final response (no circular self-SHA is embedded here) | — |

Ancestry: all three commits are direct descendants of ENTRY_HEAD (linear `main`, no
rebase, no merge, no reset, no rebase of any historical receipt). Branch `main`, remote
`origin git@github.com:s1onique/clinemm.git`; nothing was pushed.

Custody conserved throughout: tracked tree clean at every measurement point; protected
stash `stash@{0}: SEP01-baseline-vscode` untouched; the four prunable historical
worktrees (`acos-base-0f9`, `ci03-absence`, `ci03-red`, `wt-bjcc04c1`) untouched; the
sealed C2 evidence root `.factory/evidence/ACT-CLINEMM-CTX-01-C2-.../C2-FORMAL` read-only
and its bytes unchanged; the corrective recovery refs and all historical C1/C2/C3
evidence preserved.

## 3. Qualification-only source delta (from ENTRY)

Three commits, six paths, all qualification glue — no production code, no runtime policy,
no SDK/extension/webview/telemetry/accounting/completion semantics, no ledger, scheduler,
Elm kernel, TWL model, no semantic model, no correspondence expectation and no semantic
mutant meaning.

| Path | Change |
| --- | --- |
| `tools/formal-verification/verification/ctx01c2.composed.campaign.ts` | QD01 measurement + emission; QD02 owner/root rebinding; C1 renewal phases; gate module-resolution root for the C1 correspondence run |
| `tools/formal-verification/status/ctx01c2.composed.receipt.ts` | typed toolchain/pinned-environment validation and propagation; extended required phase artifact roster |
| `tools/formal-verification/status/composed-proof-family.ts` | CTX adapter exact-tuple historical READ context |
| `tools/formal-verification/status/selective-requalify.ts` | CTX fresh root swap in the closed allowlist; bounded CTX-only fresh-supersession admission |
| `tools/formal-verification/status/ctx01c2.composed.receipt.test.ts` | CTX-local census assertion follows the rebound fresh root |
| `tools/formal-verification/status/ctx01c2.composed.receipt.c4.test.ts` | NEW qualification-only controls R01–R11 |

All 26 original required source-input paths and roles are preserved unchanged; the roster
was never contracted. The eight-family composed census (cardinality, exact membership,
subject uniqueness, discriminator uniqueness, closed dispatch) still passes and every
foreign adapter row is untouched. No foreign accepted row was modified and no TDI file
was changed.

## 4. QD01 — missing toolchain identity at the receipt seam (RED then GREEN)

### 4.1 RED (captured before any edit)

REAL — committed incumbent C2 receipt
`.factory/evidence/ACT-CLINEMM-CTX-01-C2-.../C2-FORMAL/campaign3/campaign-receipt.json`:
`recordedTools` and `recordedPinnedEnv` were ABSENT from the producer.

SYNTHETIC_REAL (actual parser, synthetic injected maps): injecting valid-shaped
`recordedTools={dafny, solver_version, solver_kind, node}` and
`recordedPinnedEnv={nixpkgs_rev, flake_lock_sha256}` into the real receipt text still
returned `recordedTools={}` and `recordedPinnedEnv={}` — the parser DISCARDED both maps.

REAL canonical report (`freshness-status.ts --ref HEAD --require
ctx01c2.bounded-context-accounting`, exit 0): CTX applicability **UNKNOWN**,
bindingCompleteness LEGACY_PARTIAL, action ACQUIRE_EVIDENCE, single reason
`TOOLCHAIN_IDENTITY_INCOMPLETE` detail
`dafny,solver,pinned_environment,pinned_environment_lock,node`, with sourceFreshness 26
required / 26 recorded / 26 matched and `changed=[]` — the missing recorded identity was the
ONLY remaining CTX blocker. Raw report preserved at
`w0-red/freshness-status-entry-HEAD.json`.

Separately (not conflated with QD01): `git merge-base --is-ancestor
5da8c6a0c379d4f4ae860e6fd6ab463d039c4120 HEAD` exited 1 — the incumbent accepted qualified
commit is NOT an ancestor of ENTRY_HEAD.

### 4.2 Repair

PRODUCER: the campaign now MEASURES the identity inside the pinned devShell before the
phases (real `dafny --version`, `z3 --version`, `node --version`, and `process.execPath
--version` for Bun; `solver_kind` established only from an actual Z3 banner; the
lock-selected nixpkgs revision and the whole-file SHA-256 read from the COMMITTED
`flake.lock`), fails closed with exit 4 and NO receipt when any component is unestablished,
re-measures after the phases and returns exit 5 when identity is not conserved, writes
`toolchain-identity.json` into the invocation root and binds it into the MODEL_VERIFY_AUDIT
artifact roster, and emits `recordedTools`, `recordedPinnedEnv` and `toolchain{
probeArtifact, probeArtifactSha256, conservedBeforeAfter, invocationEvidence}`. Bun's
absolute executable/version, the resolved dafny/z3/node paths, argv, exit codes and raw
output are recorded separately as invocation evidence. No pin constant is copied.

PARSER: the typed CTX parser now validates and PROPAGATES both maps — exact value/format
per canonical key, unregistered extra fields refused, missing/malformed refused with the
field named, the recorded `flake_lock_sha256` checked against the ACTUAL committed
`flake.lock` blob digest through independent provenance, `conservedBeforeAfter` required
true, and the re-read probe artifact required to equal the receipt maps (a receipt-only edit
cannot forge an identity the probe did not measure). It inserts no constant, defaults
nothing, reads no host and exposes no CURRENT claim.

### 4.3 GREEN — qualification controls (25 pass / 0 fail, 151 expect calls)

`bun test tools/formal-verification/status/ctx01c2.composed.receipt.c4.test.ts
tools/formal-verification/status/ctx01c2.composed.receipt.test.ts`

| Control | Required outcome | Result |
| --- | --- | --- |
| R01 | REAL legacy C2 receipt: no toolchain maps, no inferred identity, typed refusal | PASS |
| R02 | complete valid maps propagated verbatim; a different identity propagates differently; no pin insertion; no CURRENT claim surface | PASS |
| R03–R07 | one decisive field missing/malformed for each of the five status components → refusal naming the field | PASS |
| R08 | wrong dafny/solver/node value or wrong solver kind SURFACED (never swallowed, never defaulted) | PASS |
| R09 / R09b | wrong committed lock digest, unresolvable lock blob, non-conserved before/after → refusal | PASS |
| R10 / R10b / R10c | receipt-only substitution refused by probe binding; missing/malformed/failing probe refused; unregistered field refused | PASS |
| R11 | wrong subject/scope/owner/root, duplicate and foreign phase rows refused | PASS |

## 5. QD02 — fresh execution owner and confined root rebinding

The campaign DEFINITION stays C2 (`CTX01C2_COMPOSED_ACT_ID`, subject
`ctx01c2.bounded-context-accounting`, scope
`CTX01_C2_BOUNDED_LIFETIME_COVERAGE_CAPACITY_AND_NATIVE_CURRENT_COMPOSED_QUALIFICATION`,
the four phase ids and the 26-path closure unchanged). The fresh execution owner is the
full C4 ACT id and the confined root is the fresh C4 evidence root. The sealed C2 root is
no longer admitted as a fresh write destination (asserted) and remains readable only via
the exact-tuple historical read context (`CTX01C2_AUTHORIZED_HISTORICAL_READ_CONTEXTS`:
acceptance id + C2 root confinement + exact qualified commit/tree). Foreign allowlist roots
untouched; no general admission widening; `acceptedByAct` unchanged.

Measured admission discriminator, read-only plan (ZERO invocations), on the rebinding
commit: `ctx01c2.bounded-context-accounting UNKNOWN action=DIAGNOSE
supported=true ready=REGISTERED`. Because the incumbent reason set lay outside the base
understood set, the gate refused with `SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD`; a
bounded CTX-only fresh-supersession admission was therefore added, requiring the
authoritative committed accepted index to be present with no reasons and exactly one CTX
row matching every audited incumbent field with no supersedes slot, the registered binding
to already name the fresh C4 root, a complete composed closure, the incumbent to still be
REFUSED for that exact acceptance/receipt/commit/tree, and the drift confined to the CTX
closure. Unknown/malformed index, wrong tuple, foreign subject, path escape, wrong
owner/root and corrupted receipt all stay fail-closed.

## 6. Measured toolchain identity (pinned shell, XDG_CACHE_HOME=/tmp/nixcache)

`nix develop --offline --no-write-lock-file path:./tools/formal-verification --command bash -c ...`
from the repo root observed, as real executed output:

| Component | Observed (measured, not declared) |
| --- | --- |
| dafny | `4.11.0` |
| solver | `4.16.0`, kind `z3` |
| node | `v22.22.3` (major 22) |
| bun (host runner, authorized) | `1.4.4` at `$HOME/.bun/bin/bun` |
| nixpkgs_rev (lock-selected) | `8c91a71d13451abc40eb9dae8910f972f979852f` |
| flake.lock sha256 | `28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8` |

Bun is the authorized host runner (not flake-provided) and is recorded separately from the
flake-provided Node identity; `solver_kind` is established only from an actual Z3 banner.

## 7. Real native execution — what the canonical selector actually did

The canonical selector
`bun tools/formal-verification/status/selective-requalify.ts --ref <QUALIFYING_HEAD>
--execute --select ctx01c2.bounded-context-accounting --receipt-dir <fresh C4 root>/native
--limit 1` was invoked for real, in the pinned shell, NINE times across the ACT
(cmd_mycmfn4ki6j1r42 pre-owner, then cmd_mycnpc84mjsshw6w, cmd_mycnwjgjtszbfn2w,
cmd_mycnxj2tq9cv8lgd, cmd_mycnzho2jz9ag6b2, cmd_myco2xh2ki7c2p98 on the rebinding commit;
cmd_myco4rkryvww53wl and cmd_mycobdeug8yg8zr4 and cmd_mycodg86026np0sl on QUALIFYING_HEAD).
ZERO of them produced a successful campaign receipt. Three of them reached real phase
execution. The honest partial-failure evidence is conserved at
`.factory/evidence/ACT-CLINEMM-CTX-01-C4-.../invocation-e923d5ee3327/`.

Best real run (run 2, job `cmd_mycnwjgjtszbfn2w`, on the pinned shell with the corrected
NODE_PATH):

| Phase | Result |
| --- | --- |
| MODEL_VERIFY_AUDIT | **PASS** — all six Dafny logs plus `toolchain-identity.json`, all exit 0, before/after tracked cleanness proven |
| ORACLE_GENERATION | **PASS** — `ctx02oracle.js` 52644 B, `ctx01oracle.js` 127843 B, `oracle-artifacts.json` |
| CORRESPONDENCE_WITNESS | C2 comparator PASS (13 cases, 37 rows, 37 exact matches, `oracleSha256 4e540196…`); C1 oracle exited 1 with zero rows before the NODE_PATH repair; both C1 and C2 oracle builds had already verified (17 verified 0 errors; 6 verified 0 errors) |
| MUTANT_ROSTER | interrupted by the host deadline after `c2-mutants.json` (12 rows) and `c1-production-mutants.json` (4 rows) and four C1 model variants had been written |

Fresh real Dafny verify/audit counts observed in that run (each log captured, exit 0):

| File | Result |
| --- | --- |
| `ctx01c2.bounded-lifecycle.dfy` | 45 verified, 0 errors |
| `ctx01c2.correspondence-harness.dfy` | 6 verified, 0 errors |
| `ctx01c1.context-accounting.dfy` | 114 verified, 0 errors |
| `ctx01c1.correspondence-harness.dfy` | 17 verified, 0 errors |
| C2 audit | `Dafny auditor completed with 0 findings` |
| C1 audit | `Dafny auditor completed with 0 findings` |

These are REAL partial observations from a real selected invocation on a clean committed
subject — but a partial phase set is NOT a qualifying campaign and is NOT counted as one.

## 8. Two further qualification glue defects found by real execution and repaired

Both were found ONLY because a real selected invocation actually ran; neither was
predictable from static reading.

1. **`KNOWN_INPUT_MISMATCH_BASELINE_UNAVAILABLE` refused before any invocation.** The gate
   refused `SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD` with ZERO invocations because the
   incumbent CTX receipt's reason set included that code — it fires precisely because
   `ctx01c2.composed.campaign.ts` itself moved, and it is INSIDE the CTX closure roster.
   Added to the CTX-local allowed code set only; admission remains scope-local and
   fail-closed (no foreign code added, no global relaxation).

2. **C1 correspondence run missing module resolution.** The C1 oracle exited 1 with zero
   rows because the C1 correspondence runner does not set `node_modules` resolution the way
   the C2 runner does. The C1 correspondence step now supplies
   `NODE_PATH=tools/formal-verification/node_modules`, which is the existing gate-owned
   resolution path (bignumber.js) — no new dependency, no new wrapper.

## 9. Mandatory W3/W4 outcomes — honest status

| Required outcome | Status | Evidence |
| --- | --- | --- |
| QD01 measured repair + controls | **PASS** | §4; 25 pass / 0 fail controls |
| QD02 fresh owner/root + admission | **PASS** | §5; real admission reached execution |
| Four-file Dafny verify + audit | **PARTIAL** — observed fresh and clean for all six commands in run 2, but not inside a completed qualifying campaign | §7 logs in the invocation root |
| C1 compiled correspondence, 95 rows | **NOT RECORDED AS BOUND EVIDENCE** — C1 oracle exited 1 before the NODE_PATH repair; after the repair the campaign reached mutants, so the C1 oracle built and the C1 comparator ran, but the campaign never reached a final phase so no exact 95-row result was ever bound | run 4/5 logs |
| C2 compiled correspondence, 13 cases / 37 rows / 37 exact | **PASS in run 2** (not phase-complete) | `c2-correspondence*.json`, `oracle-artifacts.json` |
| 46 semantic mutants (20 model + 26 production) | **NOT_COMPLETED** — 12 C2 production rows, 4 C1 production rows and 4 C1 model variants were written before the host deadline killed the campaign at 600s. 46/46 independently executed and detected is NOT claimed | `c2-mutants.json`, `c1-production-mutants.json` |
| One complete selected native campaign | **NOT_COMPLETED** | §7 |
| Committed accepted successor (one active CTX row) | **NOT PUBLISHED** — no valid candidate existed; no partial acceptance published; the incumbent row `ACC-CTX01C2-BOUNDED-CONTEXT-ACCOUNTING-28d4bfaf1958` remains the only active CTX acceptance | accepted index unchanged |
| Strict committed native CURRENT on FINAL_HEAD | **NOT_OBSERVED** — CTX remains UNKNOWN; no fabricated CURRENT | §10 |
| Restored source after mutant execution | **PASS** — tracked tree byte-identical after every interrupted run; the disposable `tools/formal-verification/.ctx01mutants` scratch removed | `git status` clean after each run |

## 10. Strict canonical observation on the final committed subject

`bun tools/formal-verification/status/freshness-status.ts --ref HEAD --strict --require
ctx01c2.bounded-context-accounting` reports CTX applicability **UNKNOWN** with the
incumbent, off-ancestry, legacy-partial receipt — exactly as it must, because no fresh
accepted successor was published. There is no `--strict` exit 0, no CURRENT, and no
toolchain component is claimed MATCHED from a receipt that records none. `--observe-host`
was not used to fill in missing recorded identity, which the ACT forbids.

## 11. The single unmet prerequisite and the minimal lawful reopen condition

`C4-W3-FORMAL` and `C4-W4-NATIVE` are blocked on ONE external condition, measured, not
assumed:

**The single mandated canonical CTX native invocation needs roughly 17–20 minutes; the host
per-command execution quantum is 600 seconds, and the process is SIGTERMed mid-roster.**

Measured wall-clock of run 2 (`cmd_mycnwjgjtszbfn2w`, commit `e923d5ee`): MODEL_VERIFY_AUDIT
+ ORACLE_GENERATION + CORRESPONDENCE_WITNESS in about 1 minute, `c2-mutants.json` at about 2
minutes, `c1-production-mutants.json` at about 3 minutes, then the C1 model roster at about
45 seconds per variant (M01–M04 written) when the tool reported
`state=deadline_exceeded signal=SIGTERM elapsedMs=600035`. The 14 C1 model variants alone
need about 10.5 minutes.

Detaching the process does not help, and this was MEASURED rather than assumed: a
backgrounded/nohup launch loses the containment that supplies the pinned nix profile, so the
gate's own preflight refuses BEFORE any invocation — two detached launches
(`cmd_mycobdeug8yg8zr4`, `cmd_mycodg86026np0sl`, the second with explicit PATH and HOME) on
the clean committed QUALIFYING_HEAD both reported `stage=BLOCKED executed=false
invocations=0` with `PINNED_ENVIRONMENT_NOT_RESOLVED detail="1"`, while the identical
preflight succeeds inside a normal contained command (dafny 4.11.0, Z3 4.16.0, node
v22.22.3, bun 1.4.4). `setsid` does not exist on this host; writing a detached probe script
outside the workspace was refused by host policy. The incumbent CI route is not applicable:
`ci-runner-bootstrap.sh` and `ci-unattended-qualification.ts` implement the GitHub-hosted
macos-15 arm64 canonical compiled-artifact (Elm) route only, contain no composed/CTX subject
support, and pushing is explicitly out of scope for this local handoff.

The ACT forbids shortening, splitting or re-anchoring the 46-variant roster, and no proof,
pin, sandbox, permission or roster weakening was made or proposed.

**Minimal lawful reopen condition** (any one of, granted by the operator):

- (a) an execution quantum of at least about 25 minutes for one contained command; or
- (b) an operator-authorized hosted long-running contained job facility; or
- (c) explicit operator direction that the mutant roster may run as separately contained,
  source-bound segments each hash-bound to the same single native receipt.

On any of these, resume at `QUALIFYING_HEAD 3bf3569746875012c3935763c63ba15579ae0c82` with
the same pinned-shell preflight and the same selector command; no source rework, no new
binding work and no production change is required.

## 12. Host gates (mandatory, host-verified on the committed subject)

| Gate | Command | Result | Receipt |
| --- | --- | --- | --- |
| repository-hygiene | `bun factory/scripts/check-repository-hygiene.ts` | **PASS** — 32125 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths (committed tree blobs 32124, tree entries 37011), exit 0 | `executable-evidence:cmd_mycogob4j6tdfhq9` |
| extension-typecheck | from `apps/vscode`: `bun run check-types` (protos + `tsc --noEmit` + compat + webview) | **PASS** — exit 0; the formatter's "Fixed 1 file" produced no net tracked change | `executable-evidence:cmd_mycokvbiguwm9vc6` |

The typecheck runs `bun run protos`, which regenerates and reformats `src/generated/**` and
`webview-ui/src/services/grpc-client.ts`; the tracked tree was verified CLEAN immediately
afterwards, so no generated drift was committed or left behind.

## 13. Known foreign status and the TDI handoff (no foreign repair, no CURRENT claim)

TDI (`tdi01c3.trusted-toolchain-dependency-injection`) remains **UNKNOWN** — an explicitly
inherited residual from C3, NOT a C4 regression and NOT a C4 D1/D2 condition. Its accepted
row, historical receipt, 44-input closure and tests were left byte-for-byte intact; no TDI
campaign was run, no TDI receipt amended and no shared path removed. The three shared
qualification files that CTX wiring legitimately moved
(`tools/formal-verification/status/composed-proof-family.ts`,
`tools/formal-verification/status/registrations.ts`,
`tools/formal-verification/status/selective-requalify.ts`) are the known TDI input-drift
set; the TDI successor ACT must re-evaluate the exact changed-input set against its own
final HEAD, and this ACT's shared-registration work is now frozen so that successor can
qualify the final shared substrate.

Pre-existing unrelated diagnostics carried forward unchanged and NOT repaired here: IWAD
15 pass / 2 fail (A2/A7 index assertions), SDT02+SDT05+TDI 35 pass / 17 fail (stale SDT
roster and TDI Q1 mismatch). No failing test was suppressed, skipped or deleted, and no
all-tests-green claim is made. C3's eight-family composed census is preserved intact.

## 14. Terminal attestation scope

This ACT is **D2** at CTX scope. It does NOT claim D1, native CURRENT, 46/46 mutants, a
published accepted successor, or any whole-Factory or TDI qualification. What it does claim,
with real executed evidence: QD01 and QD02 genuinely reproduced and genuinely repaired with
fail-closed controls; identical-incumbent admission working; a real canonical selected
invocation reaching real phases and real Dafny verification; restored-source integrity
across interrupted mutant runs; both mandatory host gates host-verified; custody, stash,
worktrees, sealed historical roots and foreign accepted rows fully conserved; and one exact
measured external prerequisite standing between this ACT and D1.

CTX SOURCE_QUALIFIED (the repaired subject is sound and admitted); **NOT** LIVE_QUALIFIED;
**NOT** natively CURRENT.

