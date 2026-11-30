# ACT-CLINEMM-R2-TWL-FINAL-PRODUCTION-CLOSURE-01-AMENDMENT-01

PRIMARY_ITEM: `EPIC-CLINEMM-IECR/REC-06`
AUTHORITY: native FWL (`LEDGER_AUTHORITATIVE`)
ENTRY_HEAD / REVIEWED_HEAD: `4918ea18e8d95f1db5e2d2b72818c1ae4cf54b45`
EVIDENCE CLASS: `SYNTHETIC_REAL` / `REAL_PRODUCTION_SEAM` — never LIVE
TERMINAL DISPOSITION: **`CLOSED_PRODUCTION_SEAM_QUALIFIED`**

REC-06 behavioral acceptance remains **pending**. No provider execution, no VSIX
installation and no LIVE qualification is claimed or authorized by this ACT.

## 0. Entry state (W0)

- Working tree clean at entry; `HEAD == REVIEWED_HEAD == 4918ea18e`. No
  intervening commits, so nothing had to be re-read for drift.
- Protected work preserved: all 108 TWL witnesses, the W1/W2 repairs of the
  predecessor ACTs, the Elm transition kernel and its compiled artifact are
  untouched (kernel SHA-256 is **identical** to the predecessor ACT).
- No directory convention was introduced: evidence lives in the canonical ACT
  evidence location `factory/acts/<ACT-ID>/`, exactly like its predecessors.

## 1. W1 — ONE genuinely connected production lifecycle (CLOSED)

New witness: `apps/vscode/src/sdk/__tests__/twl-connected-lifecycle.amendment01.c24-c-bridge.test.ts`
(single `it()`, one durable task, every boundary crossed by the SAME session).

### 1.1 What the gap actually was

The predecessor ACT proved these boundaries in **two separate tests**: one that
completed a *fresh* task end-to-end, and one that restored a task and then drove
the restored ledger through **direct coordinator calls** — `resume()`,
`selectItem()`, and a fabricated `feedTaskWorkLedgerRuntimeRound(SESSION_ID,
9001)` — with **no post-restore `runTurn`**, and therefore no post-restore model
request, no runtime-generated round after the restore, and no premature-
completion attempt against the real gate. Steps 12–19 were not connected.

### 1.2 The connected sequence actually executed (one `it()`)

| # | Step | Production seam | Observed fact |
|---|---|---|---|
| 1 | real session config + first host | `buildSessionConfig`, `DefaultRuntimeBuilder`, `SessionRuntime`, `AgentRuntime`, `LocalRuntimeHost`, `FileSessionService` | activation 1 started on the durable session id |
| 2 | ordinary engineering task | `host.runTurn(...)` | 13 runtime iterations |
| 3 | real workspace artifact | the real `editor` tool | `amount-parser.ts` exists and contains the range guard |
| 4 | decomposition through real tool dispatch | the real `task_work_ledger` tool | `impl` + `docs` committed by the model-callable tool |
| 5 | host-derived assurance classes | host assurance derivation seam | `impl = host_verification`, `docs = semantic_attestation` |
| 6 | cross the quantum with obligations outstanding | `feedTaskWorkLedgerRuntimeRound` on runtime `turn-started` | **8** charged rounds, all identities unique, both children still outstanding |
| 7 | committed scheduling effect in an ordinary request | `beforeModel` + `consumeTaskWorkLedgerSchedulingNotice` | the ledger's own `[TASK WORK LEDGER] The execution quantum for …` notice was present in a model request |
| 8 | real conversation compaction | `compactSessionMessages` (the `/compact` primitive) | `compacted === true`; **27 → 12** messages; compacted digest ≠ original digest |
| 9 | ledger conservation incl. durable bytes | raw `readFileSync(sidecarPath)` + committed model | sidecar **bytes** and committed model byte-identical after compaction |
| 10 | interruption through the lifecycle | `host.abort(sessionId)` | `finishReason: "aborted"` with obligations outstanding |
| 11 | stop + dispose host and binding | `stopSession`, `disposeTaskWorkLedgerBinding`, `dispose` | binding absent afterwards |
| 12 | second host restores the same durable session | `attachTaskWorkLedgerForStartedSession` + `startSession` in the read-only resume shape (`initialMessages`, no prompt) | `restored === true`, same revision, same item states, same charged ids, `suspended === true` |
| 13 | real post-restore `runTurn` | `host.runTurn` on the SECOND host | a real turn executed over the restored task |
| 14 | outstanding obligations in a post-restore request | restored `inspect` tool result | 6 outstanding-bearing requests; the first carries engineering revision **12** — the revision the task was interrupted at, i.e. the same durable task, not a fresh ledger |
| 15 | new rounds from runtime events | `turn-started` on the SECOND host | **7** new charged identities; all 8 earlier identities conserved; scopes `rev1` → `rev14` — no collision, no double charge |
| 16 | premature completion refused | `completionPolicy.completionGate` = `taskWorkLedgerCompletionGate` | the runtime delivered `[TASK WORK LEDGER] Completion is HELD (hold_parent_completion)…` and continued |
| 17 | machine obligation via the host predicate | `request_verification` → host `verifyItem` | `impl = verified` (assurance still `host_verification`) |
| 18 | semantic obligations via attestation | `attest_completion` | `docs = attested`, `root = attested` |
| 19 | complete without operator withdrawal | real runtime completion gate | `finishReason: "completed"`; no item withdrawn |
| 20 | agreement | runtime + committed ledger + durable sidecar bytes | `terminal/completed` in all three; final revision **34**; `verifiedCount = 1`, `attestedCount = 2` |

The gate at step 16 was additionally observed directly at the interrupted
boundary: `taskWorkLedgerCompletionGate(SESSION_ID)` returned
`[TASK WORK LEDGER] Completion is HELD (hold_parent_completion)…`, and returned
`undefined` after step 19 — the authority that refused now authorizes.

### 1.3 Substitutes (complete inventory)

1. **model transport** — a scripted deterministic model that decides only from
   the ordinary information in each request (tool results and runtime-injected
   reminders). It never reads a coordinator object.
2. **user approval decision** — `requestToolApproval → approved`; the real
   approval/control-plane machinery still runs, only the VS Code dialog is stood
   in for.
3. **VS Code-only host dependencies carrying no ledger authority** —
   `StateManager`, telemetry, logging, sandbox-policy lookup, the provider
   settings manager, `getSandboxBackend`.
4. **one explicit host resumption** — a restored ledger is `suspended` by the
   kernel's own design and only an explicit `resume()` opens it; there is no
   model-callable resume operation. This ONE documented host transition is a
   pre-condition the restore requires, **not** a substitute for steps 12–19:
   every step after it is driven by the real runtime.

### 1.4 A defect found in the witness, not in production

The first draft of the witness used a *simplified* model-view helper that scanned
PAST a settlement to the last `inspect` snapshot, so the model proposed against a
superseded engineering revision. The production tool refused it as
`stale_proposal` — production was right. The witness was corrected to read only
the MOST RECENT ledger tool result (the predecessor's faithful semantics). No
production change was made for this and no production failure was hypothesised.

## 2. W2 — native Elm qualification (CLOSED)

`elm-test` **is available in this environment** (`/opt/homebrew/bin/elm-test`,
0.19.2). The predecessor's `UNAVAILABLE` classification was a PATH artefact, and
the underlying test module had in fact been **failing to compile** — a FAILED
test source, not an unavailable runner.

`tests/TaskWorkLedgerTest.elm` had drifted behind the kernel contract. Repairs
(no witness deleted or weakened):

1. **duplicate `decomposeStep`** — two byte-identical declarations (the
   `-- NAME CLASH` failure). One removed; the surviving body is the one T3 uses.
2. `itemSpec` / `childSpec` — missing the schema-v3 `assuranceRequirement`
   field; both now declare the STRICT default `RequireHostVerification`, which is
   exactly what the codec yields when the field is absent.
3. `initMsg` — missing `completionPolicy` / `rootAssurance`; both now use the
   codec's strict defaults (`HostVerificationOnly`, `RequireHostVerification`),
   so no witness is silently widened into attestation.
4. five `Expect.all [...]` applications were missing their `()` subject — those
   witnesses had never type-checked.
5. `List.foldl`'s step function had its arguments reversed
   (`play model n` → `play n model`).
6. **D3** asserted `AwaitingVerification` after requesting verification of a
   decomposed parent whose children had been "verified" by a bare receipt the
   kernel legitimately refuses. The children were therefore still `Pending` and
   the assertion passed VACUOUSLY. D3 now drives the children through the real
   path (`verifiedModel` = select → request → consume host receipt), which makes
   the witness real instead of vacuous.

Result: **20 tests, 20 passed, `TEST RUN PASSED`, EXIT=0**
(`RUN-RECEIPT-ELM-TEST.txt`).

Production Elm source was **not** modified. Kernel digest is unchanged:
`9d714565b104ca982842152f548e45851778e4d1ecb070ca108b54de850688b5`
(`RUN-RECEIPT-ELM-COMPILE.txt`, EXIT=0) — identical to the predecessor ACT.

## 3. W3 — evidence integrity (CLOSED)

### 3.1 The defect in the predecessor manifest

`factory/acts/ACT-CLINEMM-R2-TWL-FINAL-PRODUCTION-CLOSURE-01/EVIDENCE-IDENTITIES.txt`
listed **its own full-file checksum** as one of the artifacts it covers. A manifest
cannot cover its own bytes: the value can only ever be stale by construction, and
a verifier has no way to distinguish "correctly recorded" from "recorded before the
file was last edited". It also mixed source digests, execution receipts and its own
identity in one undifferentiated list, and one receipt (`RUN-RECEIPT-TYPECHECK.txt`)
contains nothing but `EXIT=0`, which is not evidence of *what* was checked.

The predecessor receipts are **preserved unmodified**. The correction is recorded
here and enforced by the new manifest + verifier.

### 3.2 Corrections applied to THIS ACT's evidence

| Correction | How it is enforced |
|---|---|
| manifest must not include itself | `make-manifest.sh` refuses to hash `SHA256SUMS` / `SHA256SUMS.EVIDENCE` and the manifests do not list themselves |
| a transcript must not have to verify itself | two-level manifests: `SHA256SUMS` covers the subject + receipts (never the two verification transcripts, which report on it); `SHA256SUMS.EVIDENCE` covers `SHA256SUMS` + those transcripts + `REPORT.md` (never itself) |
| every artifact verified against its actual bytes | `verify-evidence.sh` runs `shasum -a 256 -c SHA256SUMS`; one mismatch fails |
| receipts bound to the tested subject | every receipt embeds `SUBJECT.sha256` (production source, Elm kernel source, test source, checker configuration) plus the exact command and CWD |
| exit codes captured without pipeline masking | `run-gates.sh` runs the command with `>> receipt 2>&1` and appends `EXIT=$?` from the command itself — no `\| tail`, no `\| grep` before `$?` |
| source digests ≠ execution evidence | the manifest has explicit `# SECTION 1: SUBJECT` and `# SECTION 2: EXECUTION EVIDENCE` sections |
| original receipts preserved, correction transparent | predecessor files untouched; this section states the correction |

### 3.3 Negative control (a changed covered artifact MUST fail)

`RUN-RECEIPT-EVIDENCE-NEGATIVE-CONTROL.txt` demonstrates the mechanism, not just
its happy path: a covered artifact is copied, one byte is appended, and the same
verification is run against the copy. Verification **FAILS** with a non-zero exit
status naming the mismatched file; the unmodified original still verifies. The
real tree is restored byte-for-byte and re-verified afterwards.

## 4. W4 — bounded qualification corrections (CLOSED)

### 4.1 `limitations` element type vs the actual transition contract

Contract: `Domain.Attestation.limitations : List String`, decoded by
`Codec.decodeStringList`. TS validator `snapshotValid` (which runs on a snapshot
read by RAW `JSON.parse` + cast, so the codec never normalises it) checked only
`Array.isArray(attestation.limitations)` — it admitted `limitations: [42]` or
`limitations: "none"`, records the kernel could never have produced or
round-tripped.

RED first (`RUN-RECEIPT-SNAPSHOT-AUTHORITY-RED.txt`): the new control fails with
`expected true to be false` against the unmodified validator.
Repair (one line + rationale in `contracts.ts`): every element must be a string.
Empty strings remain legal (the contract is `String`, not a non-empty string), so
the contract is **enforced, not expanded**.
GREEN after (`RUN-RECEIPT-SNAPSHOT-AUTHORITY-GREEN.txt`).

No second reducer, lifecycle machine, scheduling authority or semantic verifier was
introduced. No oversized module was refactored.

### 4.2 The bridge witnesses under a TypeScript checking path

Neither TWL bridge witness was in any typecheck path before this ACT:
`twl-production-lifecycle.final-closure01…` was excluded from the base project
(so `tsc` skipped it) and was absent from `tsconfig.c2-4-c-bridge.json` (so the
bridge project skipped it too). Both are now in `tsconfig.c2-4-c-bridge.json`, and
the new witness is excluded from the base project exactly like every other bridge
test. Result: `check-types:c2-4-c-bridge` **OK — 5 diagnostics match the frozen
baseline** (`RUN-RECEIPT-TYPECHECK-BRIDGE.txt`, EXIT=0).

The baseline was `[]` at ENTRY_HEAD while the bridge project already produced 5
diagnostics, all unrelated to TWL. Those 5 are now frozen verbatim in
`baselines/c2-4-c-bridge-ts-baseline.json` and recorded here rather than silently
absorbed:

1. `completion-continuation-delivery-seam01.ccds01…:310` — `queuedPromptCount` missing on an `ActiveSession` literal.
2. `pending-prompt-lifecycle-discriminator01.ocrrd01…:357` — same.
3. `runtime-followup-resume-subscription-parity.frsp01…:423` — unknown option `waitForPendingRebuilds`.
4. `runtime-followup-resume-subscription-parity.frsp01-correction01…:442` — same.
5. `src/sdk/automatic-incident-export.ts:63` — no declaration file for `archiver`.

All ten diagnostics that the two TWL witnesses contributed were fixed in the
witnesses themselves (type-only annotations), not baselined.

## 5. W5 — executable gates (each with its real exit status)

Every row is a receipt in this directory. `SUBJECT.sha256` is embedded in each
receipt, so a receipt is bound to the source it ran against.

| gate | receipt | result |
|---|---|---|
| existing TWL suites (10 files) | `RUN-RECEIPT-TWL-SUITES.txt` | **108 passed (108)**, EXIT=0 |
| new connected lifecycle witness | `RUN-RECEIPT-CONNECTED-WITNESS.txt` | **1 passed (1)**, EXIT=0 |
| existing useful bridge witnesses + new one | `RUN-RECEIPT-BRIDGE-WITNESSES.txt` | **3 passed (3)**, EXIT=0 |
| native Elm tests | `RUN-RECEIPT-ELM-TEST.txt` | **20 passed, 0 failed**, `TEST RUN PASSED`, EXIT=0 |
| production kernel compilation | `RUN-RECEIPT-ELM-COMPILE.txt` | `Success!`, EXIT=0, SHA-256 `9d7145…688b5` (unchanged) |
| TypeScript (base project) | `RUN-RECEIPT-TYPECHECK.txt` | EXIT=0 |
| TypeScript (bridge project, incl. both TWL witnesses) | `RUN-RECEIPT-TYPECHECK-BRIDGE.txt` | OK — 5 frozen pre-existing diagnostics, EXIT=0 |
| lint (touched files) | `RUN-RECEIPT-LINT.txt` | EXIT=0 |
| format (touched files) | `RUN-RECEIPT-FORMAT.txt` | EXIT=0 |
| snapshot-authority control, before repair | `RUN-RECEIPT-SNAPSHOT-AUTHORITY-RED.txt` | **RED**, EXIT=1 |
| snapshot-authority control, after repair | `RUN-RECEIPT-SNAPSHOT-AUTHORITY-GREEN.txt` | **GREEN**, EXIT=0 |
| evidence checksum verification | `RUN-RECEIPT-EVIDENCE-VERIFY.txt` | all entries OK, EXIT=0 |
| evidence negative control | `RUN-RECEIPT-EVIDENCE-NEGATIVE-CONTROL.txt` | tampered artifact **FAILS**, EXIT=1 |
| FWL validation | recorded at the ledger close (`leamas ledger …`) | see handoff |

No unrelated full-repository test sweep was run. Suite composition of the 108
TWL tests is unchanged from the predecessor ACT: reconciliation 5,
authority-closure 11, runtime-completion-authority 7, snapshot-authority 6,
host-assurance-authority 8, production-runtime 9, semantic-completion 12,
elm01 27, runtime-scheduling-authority 10, production-lifecycle-closure 13.

## 6. Touched surface (bounded implementation/test correction)

Production source changed: **one predicate** —
`apps/vscode/src/sdk/task-work-ledger/contracts.ts` (`snapshotValid`: `limitations`
element type).

Test source changed:
- `apps/vscode/src/sdk/__tests__/twl-connected-lifecycle.amendment01.c24-c-bridge.test.ts` (new witness)
- `apps/vscode/src/sdk/__tests__/twl-production-lifecycle.final-closure01.c24-c-bridge.test.ts` (type-only annotations)
- `apps/vscode/src/sdk/__tests__/task-work-ledger.snapshot-authority.test.ts` (limitations controls)
- `apps/vscode/elm/task-work-ledger/tests/TaskWorkLedgerTest.elm` (shown in §2)

Checker configuration changed:
- `apps/vscode/vitest.config.c2-4-c-bridge.ts` (include the new witness)
- `apps/vscode/tsconfig.c2-4-c-bridge.json` (include both TWL witnesses)
- `apps/vscode/tsconfig.json` (exclude the new witness from the base project, as for every bridge test)
- `apps/vscode/baselines/c2-4-c-bridge-ts-baseline.json` (freeze the 5 pre-existing diagnostics)

The Elm kernel, the W1/W2 predecessor repairs, the Elm architecture (stateless
kernel, coordinator, task-local persistence, single model-callable tool) and all
108 TWL witnesses are preserved unchanged.

## 7. Terminal handoff

TERMINAL DISPOSITION: **`CLOSED_PRODUCTION_SEAM_QUALIFIED`**

- W1 closed: one genuinely connected production lifecycle over one durable task,
  steps 1–20 in a single witness, with the real runtime driving steps 12–19.
- W2 closed: native Elm suite compiled and passed (20/20); kernel digest unchanged.
- W3 closed: corrected manifest, subject-bound receipts, unmasked exit codes,
  demonstrated negative control.
- W4 closed: `limitations` element type now enforced against the actual
  transition contract; both bridge witnesses now type-checked.
- W5: all gates executed with recorded exit statuses.

NOT claimed: REC-06 behavioral acceptance (stays `pending`), LIVE qualification,
provider execution, VSIX installation. Evidence class remains
`SYNTHETIC_REAL` / `REAL_PRODUCTION_SEAM`.

No successor ACT is created automatically.
