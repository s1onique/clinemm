# ACT-CLINEMM-APPLICATION-VERIFICATION-01-CORRECTION-01 — Terminal report

**Disposition: `APPLICATION_VERIFICATION_AUTHORITY_QUALIFIED`.**

The reproduced evidence-authority and isolation defects of the predecessor implementation are
closed, the predecessor's production-seam capability is conserved, and the executable evidence
is bound to a committed implementation. **No GUI qualification and no live-model qualification
is implied.**

---

## 1. Reproduced predecessor counterexamples and their RED/GREEN result

All 15 counterexamples were reproduced against the predecessor (`f78625dd4`) before any repair,
in a dedicated probe whose every test asserts that the defect **is present**. The probe is
preserved at `evidence/w0-counterexamples.probe.test.ts.predecessor.txt` and its captured run at
`evidence/w0-counterexample-probe.txt` (**15 passed**). The per-counterexample analysis is
`W0-COUNTEREXAMPLES.md`.

| Id | Counterexample | Predecessor | After repair |
|---|---|---|---|
| R1.1 | `itemState` → `unverified` while the verdict is `verified` | **PASS** (accepted) | **FAIL** (C1.1) |
| R1.2 | `itemState` → `null` | **PASS** (accepted) | **FAIL** (C1.2) |
| R1.3 | Durable committed state absent from the evidence model | **not expressible** | **FAIL** (C2.1) |
| R1.4 | Durable revision conflicting with the committed revision | **PASS** (accepted) | **FAIL** (C2.2) |
| R2.1 | Drive exception | env leaked, scratch leaked, failure evidence lost | env restored, scratch removed, evidence preserved (C4.1) |
| R2.2 | Binding-disposal failure | manager disposal **skipped**, whole cleanup cancelled | remaining obligations still attempted and reported (C5.1) |
| R2.3 | Command-manager disposal failure | env leaked | env restored, scratch removed, failure reported (C5.2) |
| R3.1 | Pre-existing scratch dir for the same logical run id | adopted, then **deleted** | conserved (C6.1) |
| R3.2 | Two invocations, same run id | earlier evidence **overwritten** | both preserved byte-for-byte (C7.1) |
| R3.3 | Two invocations, shared destination | shared artifact path | distinct artifact paths (C7.2) |
| R3.4 | Path with a space and an apostrophe | command **rejected** (exit 2), no artifact | artifact produced at the declared path (C6b.1) |
| R4.1 | Foreign subject head | **PASS** (accepted) | **FAIL** (C3.1) |
| R4.2 | Extension version `UNKNOWN` | **PASS** (accepted) | **FAIL** (C3.2) |
| R4.3 | Absent Elm kernel digest | **PASS** (accepted) | **FAIL** (C3.3) |
| R5.1 | Expectations rebuilt from the record under judgement | substituted evidence **accepted** | **FAIL** (C8.1) |

**NOT_REPRODUCED (recorded, not repaired on that basis):**

1. **R4.2b — an empty-string extension version** was already rejected by the predecessor's
   `MISSING_OBSERVABLE` check.
2. **R3.4 — a silent path mis-targeting.** The hypothesis that the artifact would land on a
   *different* path did not reproduce: the apostrophe makes the shell **reject** the command
   (exit 2). The underlying defect (an unquoted path) did reproduce, and the repair fixes both
   manifestations.

**The RED/GREEN receipt.** `evidence/w1-red-green-comparison.txt` feeds the same semantic
mutations to the predecessor verifier and the repaired verifier, each in its own record shape,
with a genuinely valid base record (both accept it):

```
counterexample                       | predecessor | repaired
(none — the valid base record)       | PASS       | PASS
R1.1 itemState -> unverified         | PASS       | FAIL
R1.2 itemState -> null               | PASS       | FAIL
R1.3 durable revision conflicts      | PASS       | FAIL
R1.4 durable unavailable             | PASS       | FAIL
R4.1 foreign source head             | PASS       | FAIL
R4.2 extension version UNKNOWN       | PASS       | FAIL
R4.3 kernel digest absent            | PASS       | FAIL
R5.1 foreign session identity        | PASS       | FAIL
```

## 2. The bounded repair

Production semantic delta: **zero**. Every change is inside the verification harness.

| Area | Repair |
|---|---|
| Verifier authority | `apps/vscode/src/dev/verify-clinemm/evidence.ts` — the acceptance criteria live only in `PilotExpectations`; source identity is separated from executable build identity; the verdict, the item state and the durable committed state must agree; the durable snapshot is re-read independently; the observed incident classification is checked against the declared scenario; the artifact is re-read and evaluated against the declared markers; any path outside the declared evidence root is refused. |
| Independent expectations | `apps/vscode/src/dev/verify-clinemm/identity.ts` (new) — derives the expectations from the **run request** and the **authoritative repository/build identities**: the git HEAD, the extension version, the digest of the compiled Elm kernel read through the **production** resolver `resolveTaskWorkLedgerKernelPath()`, and the digest of the SDK build actually executed. |
| Isolation | `apps/vscode/src/dev/verify-clinemm/pilot.ts` — the scratch root and the per-invocation evidence namespace are allocated with **exclusive unique-directory creation**; the caller allocates the session/task identity; the artifact path is shell-quoted safely; `CLINE_SESSION_DATA_DIR` is actually redirected (the skill documentation always claimed it); the sandbox relaxation is confined to the command-execution window. |
| Cleanup | Every cleanup obligation is attempted independently, so a failed disposal cannot cancel the others; the environment is restored on success **and** failure; failed-run evidence survives cleanup; the cleanup results are **observed** from the filesystem, and a failed obligation fails the verification. |
| Boundary | The scripted-model and runtime scaffolding was removed from the driver — the pilot drives no model at all, so the model-driven lifecycle is honestly `NOT_EXECUTED`. The feature map and the skill now carry the four evidence classes with their canonical Leamas mapping. |
| Feature map | The consistency check gained the **row-to-file identity** rule, proven with a negative witness (`evidence/feature-map-negative-witness.txt`). The rule's first implementation silently never fired because its regex assumed the wrong column layout; the negative fixture exposed that, and the parsing was rewritten to be column-layout independent. |

## 3. Actual resource and environment conservation

Observed by the witnesses against the **actual** filesystem and environment state — never a
driver-reported boolean:

- The run-owned scratch root is created exclusively and is removed; a pre-existing directory for
  the same logical run id is **conserved**, sentinel and all.
- Every managed environment variable (`HOME`, `CLINE_DIR`, `CLINE_SESSION_DATA_DIR`,
  `CLINEMM_TASK_WORK_LEDGER`, `CLINEMM_TWL_SEMANTIC_ATTESTATION`, `CLINEMM_EXPERIMENTAL_SANDBOX`)
  is restored on success and on failure; the restoration result is observed.
- A binding-disposal failure still allows the command-manager disposal, the environment
  restoration and the scratch removal to complete; the failure is reported in `cleanupErrors`,
  so the run is not a PASS.
- A drive exception still removes the scratch root and still leaves the failure evidence behind;
  the run-owned paths travel on the raised `PilotRunFailure` so the state can be inspected.
- Repeated invocations preserve earlier evidence byte-for-byte; every invocation owns a distinct
  evidence namespace and a distinct artifact path.

## 4. Exact committed subject identity

The qualification ran from a **clean checkout** of the committed subject
(`git worktree add /tmp/clinemm-subject <SUBJECT_HEAD>`), with the generated artifacts rebuilt
**inside that checkout** from that source: the SDK (`bun run build:sdk`), the protos
(`bun run protos`) and the Elm kernel (`build-elm.sh` with a writable `ELM_HOME`).

| Fact | Observed value |
|---|---|
| SUBJECT_HEAD | `90e6f298eb2bead234198863064be4af4b67c73b` |
| Tree identity | `8c532db766c352e643f11c4f5e7a56fc8f6ab7c3` |
| Tracked cleanliness, pre-run | `tracked_dirty_count=0` |
| Tracked cleanliness, post-run | `tracked_dirty_count=0` |
| Extension version | `4.1.26` |
| Elm kernel digest / bytes | `5af24ffa32d46ec05053b951897b2bb051fcfa9f449d7e7289a36b701e8bc1b9` / `202278` |
| SDK build — `@cline/shared` | `2dadd6899c0c5d2b54e2e24d50c5a0690139e720edf1de501e64ebe266d82aaa` / `276578` |
| SDK build — `@cline/agents` | `e7090c6a46e1da20474f3fa09499912f4df1d711aa7e61e4293c1f9ab59009df` / `254981` |
| SDK build — `@cline/core` | `778d1d02140f6c44d8c55e8eeb9fb375e0f8ec89d6e160fc6dd1b7070602a9a5` / `1597247` |
| Combined SDK build digest (recorded in every evidence record) | `12316950088c996ab30c7f58b112c99514fed149a69074a88ffeb77721f563ff` |
| `bun .cline/skills/verify-clinemm/scripts/check-feature-map.ts` | `OK (3 features, 3 ids)` — exit `0` |
| `bunx vitest run --config vitest.config.verify-clinemm.ts` | `2 passed (2)` files, `28 passed (28)` tests — exit `0` |
| Qualification runner | exit `0` |

The Elm kernel digest rebuilt from the committed source equals the digest the predecessor
recorded (`5af24ffa…`), so the kernel build is reproducible and the recorded identity is
comparable across the two runs.

Per-run evidence paths, byte sizes and SHA-256 digests are in
`evidence/qualification/qualification-manifest.txt` (§5), and the verifier verdicts are in the
same manifest (§7): every record shows `command.terminalState=exited`, `twl.verdict=verified`,
`twl.itemState=verified`, `ledgerRevision=5`, `twl.durable.available=true`,
`twl.durable.revision=5`, `incident.classification=missing`,
`cleanup.runOwnedRootRemoved=true`, `cleanup.evidenceRetained=true`,
`cleanup.environmentRestored=true` and `cleanup.cleanupErrors=[]`.

## 5. Evidence classifications

| Artifact | Class here | Leamas class |
|---|---|---|
| `.cline/skills/verify-clinemm/SKILL.md`, the feature map, the consistency check | `STRUCTURAL` | `structural` |
| The qualification manifest and the per-run evidence records (the preserved durable TWL snapshot, the produced artifact) | `REAL_PRODUCTION_SEAM` | `live_qualification` |
| The W0 probe, the RED/GREEN comparison, the mutated verifier fixtures (V4, C1–C3, C8), the feature-map drift fixture | `SYNTHETIC` | `review` |
| The model-driven application lifecycle, the GUI surfaces, the live-provider boundary | `NOT_EXECUTED` | *(not registered — a gap is not evidence)* |

## 6. Remaining unqualified application boundaries

| Boundary | Status | Exact reopen condition |
|---|---|---|
| Model-driven task submission (`AgentRuntime` → `run_commands`) | `NOT_EXECUTED` | A deterministic provider fixture wired at the model boundary and driven through the real `AgentRuntime`. |
| A causally connected application task journey | `NOT_EXECUTED` | The model-driven boundary above, plus a session-scoped incident belonging to the same task. |
| Webview / chat-row presentation | `NOT_EXECUTED` | A GUI-capable session where the debug harness can attach to VS Code. |
| Live model provider | `NOT_EXECUTED` | An authorized operator change of the configured model. |
| A populated Flight Recorder export bundle | `NOT_EXECUTED` | A real incident for a real task (an operator capture, or a genuinely failing task). |
| TWL completion hold, round/quantum accounting, semantic attestation | `NOT_EXECUTED` | Extend the pilot recipe; the verifier assertions are the extension point. |

Two environment limitations were found and are **harness artifacts, not subject defects**:

1. The inherited `TMPDIR` can be a sandbox-synthesized temp root that is **removed while the run
   is in flight**, which invalidates every nested path a child derives from it (observed as an
   `ENOENT` on a Vitest SSR temp file). The qualification runner therefore owns a stable temp
   root under `/tmp`.
2. The main working tree's `sdk/packages/*/dist` was **stale** relative to the committed source.
   The qualification rebuilt the SDK inside the clean checkout so the recorded SDK build
   identity is the one the subject source actually produces.

## 7. Canonical Leamas terminal disposition

`APPLICATION_VERIFICATION_AUTHORITY_QUALIFIED` — the reproduced authority and cleanup defects
are closed, the existing production-seam capability is conserved, and the executable evidence
is bound to the committed implementation. **No GUI or live-model qualification is implied.**

The successor evidence is registered through the canonical ledger
(`leamas ledger evidence add`), the predecessor's historical evidence is preserved unchanged,
and the retired Markdown board was not restored, rewritten or hand-edited.

## 8. What was deliberately NOT done

- No new framework, no successor ACT, no new daemon, control server, container platform or
  orchestration service; the repair stays inside the existing driver, verifier, witness suite and
  skill.
- No production semantic change: the driver, the verifier and the feature map are verification
  harness artifacts, and the SDK, the extension host and the TWL kernel were not modified.
- No incident was manufactured and no internal application state was mutated to force a
  successful export.
- The operator's installed extension, `~/.cline` data, shared session and configured production
  model were not touched; the destructive counterexamples used exclusively test-owned sentinels.

## 9. Executable gates — observed results

| Gate | Result |
|---|---|
| Dedicated `verify-clinemm` witness suite (`vitest.config.verify-clinemm.ts`) | **28 passed (28)**, 2 files passed, exit `0` |
| Feature-map consistency check | `OK (3 features, 3 ids)`, exit `0` |
| Feature-map negative witness (SYNTHETIC drift fixture) | DRIFT detected, exit `1` — `evidence/feature-map-negative-witness.txt` |
| TypeScript typecheck (`apps/vscode`, `tsc --noEmit`) | exit `0` |
| Git diff check | `git status --porcelain` empty; working tree clean at the closing commit |
| Evidence hash and identity verification | all registered artifacts re-hashed and byte-size checked against the ledger records: **ALL EVIDENCE HASHES VERIFIED** (see §10 — this row was initially FALSE and was corrected) |
| Leamas ledger validation | `ledger validation PASSED`; the generated board projection passes its `--check` gate |
| Relevant existing production-seam bridge tests (`vitest.config.c2-4-c-bridge.ts`) | **14 failed files / 25 failed tests** — **pre-existing, not caused by this ACT** (see below) |

### The bridge-suite failures are pre-existing

The bridge suite fails on this repository **before and after** the correction, so it is recorded
as a pre-existing condition rather than as a qualification of this ACT. The evidence:

1. The failing files all live in `src/sdk/__tests__/**`, `src/sdk/instance-store/**`,
   `src/core/storage/**` and `src/shared/storage/**`. This ACT changed **only**
   `apps/vscode/src/dev/verify-clinemm/**`, `.cline/skills/verify-clinemm/**` and `docs/**` —
   and the bridge config's include set does not contain the verification harness at all.
2. The identical suite was run on the **predecessor commit** (`c12b7a105`, a detached worktree
   with the same SDK build, the same dependencies and its protos regenerated): **26 failed files
   / 28 failed tests** — the predecessor fails *more* than the corrected tree (14 / 25).
3. The failing-file sets were compared directly. Exactly one file fails only in the corrected
   run — `pending-prompt-drain-after-completing-run.pprd01.c24-c-bridge.test.ts`. It is a
   timing-sensitive pending-prompt test that **passes in isolation on both trees**
   (2 passed / 2 passed on the corrected tree and on the predecessor), and it also failed in
   the predecessor's first run. It is a load-sensitive flake, not a regression.

### Environment artifacts found (not subject defects)

1. The inherited `TMPDIR` can be a **sandbox-synthesized temp root that is removed while the run
   is in flight**. Every child process that then derives a path from it fails with `ENOENT` — in
   the bridge suite this appeared as 64 files failing to collect. The qualification runner
   therefore owns a stable temp root under `/tmp`, and the bridge suite passes with the same
   treatment. No product code was changed for this.
2. The main working tree's `sdk/packages/*/dist` was **stale** relative to the committed
   source; the qualification rebuilt the SDK inside the clean checkout so the recorded SDK build
   identity is the source-bound one.

---

## 10. A NEW defect found during independent re-verification — and its repair

Every gate in §9 was re-run independently against the committed implementation rather than
inherited from the report's own claim. One gate did **not** hold, and it was a defect in this
ACT's own evidence binding.

### What was found

The ledger evidence record `EVID-APPVERIF-CORR-05` binds the terminal report with
`sha256=2951f7c0…`, `byte_size=13420`, `publication_head=4604d048c`. Those values were correct
**at registration** (commit `9507267fe`). But commit `961d9db5a` then **amended `REPORT.md`**
(+42 lines, recording the executable gate results) **without re-registering the evidence**. At
`HEAD` the artifact is `e334511c…` / `16477` bytes, so the record no longer described its own
artifact. Re-hashing all registered artifacts yielded **4 MATCH, 1 MISMATCH**.

The consequence is a self-reference defect: **the terminal report registers its own digest and
then amends itself**, so the report's own gate row — "Evidence hash and identity verification …
ALL EVIDENCE HASHES VERIFIED" — was **false at `HEAD`** while reading as true.

This is exactly the class of defect the correction exists to close (evidence that cannot
establish what it claims), reproduced against this ACT's own deliverable rather than against the
predecessor.

### The bounded repair

No production semantic change; the repair is confined to the evidence binding and this report.

1. The report **as published at `4604d048c`** is preserved as an immutable artifact at
   `evidence/terminal-report-as-published-4604d048c.md`, byte-identical to what
   `EVID-APPVERIF-CORR-05` registered (`2951f7c0…` / `13420` bytes — verified by re-hashing).
2. `EVID-APPVERIF-CORR-05` is **repointed** to that immutable artifact, so the historical
   binding becomes truthful again and can no longer drift when the live report is amended.
3. The **amended final report** is registered as **successor evidence** with its own true
   digest, byte size and publication head.

Both mutations go through the `leamas` CLI (`evidence repoint`, `evidence add`) with
`--expect-revision`; `.leamas/ledger/` is never hand-edited, and the predecessor's historical
evidence is conserved rather than rewritten.

### Why this is not a regression of the predecessor's defects

The predecessor counterexamples (R1–R5) are unchanged and still closed — the RED/GREEN
comparison was re-executed from a detached worktree of `f78625dd4` and reproduced exactly:
the predecessor verifier **PASS**es all eight authority counterexamples, the repaired verifier
**FAIL**s all eight, and both accept the valid base record. This defect is in the *evidence
binding of the report*, not in the verifier's authority: the verifier itself correctly refuses a
digest that does not match the artifact on disk (§1, `CONTRADICTION` on digest mismatch), which
is the property that made this defect detectable.
