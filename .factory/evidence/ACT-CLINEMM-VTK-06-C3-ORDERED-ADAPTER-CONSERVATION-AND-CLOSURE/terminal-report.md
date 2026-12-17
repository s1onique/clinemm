# ACT-CLINEMM-VTK-06-C3 — Ordered adapter conservation and lifecycle closure

EPIC=EPIC-CLINEMM-FORMAL-VERIFICATION-01
TERMINAL OUTCOME: **D1 — VTK06_EVIDENCE_LIFECYCLE_CORE_V3_QUALIFIED** (scope below; no live or system-wide claim)

## 1. Identity

| Role | Identity |
| --- | --- |
| Entry HEAD (predecessor-reported) | `696b6c129ccc6c408016ffacbd3ed044df0cddf7` |
| Entry TREE | `f68af20c85029a0fd442622f10c6bd1a7dd6a678` |
| Pre-C2 reference entry used for the discriminator | `2f20eb334e0df304f5e2046174916d670e026082` |
| Correction + witness commit (HEAD at qualification) | `e7ce368536339f6993d921e5962bc36b48830cd2` |
| TREE of the qualified source commit | `6dcfb2eceb83ba134711800fac0a21a190f46ce3` |
| Final commit (evidence bundle only, no source delta) | HEAD at submission (see final account) |

Repository observations: branch `main`; the only untracked path before and after the work is the explicitly exempt
VTK-05 generated directory `tools/formal-verification/verification/harness_vtk05_correspondence-py/` (preserved, never
cleaned). Stashes preserved and untouched: `stash@{0} cb839fdfc7e47df720c924c98b9ec6a744b0226d (daf01-wip)`,
`stash@{1} 7e501263a5a52a1793458e4d273ab29f9622461d (WIP on main: …DURABLE-JOB-OBSERVATION-01-CORRECTION-02)`.

## 2. W0 — Reconciled discriminator (RED, before repair)

The C2 adapter (`39891d2b8`) built the gate facts object EAGERLY, so `receipt.*`, `input.check.*` and
`hasAuthorizedLocalCheckCapability(input.check)` were evaluated BEFORE the pure gate decided. The pre-C2 entry
(`2f20eb3`) refused on the assurance ceiling and on the unauthenticated-receipt guard before reading any receipt
field, and probed the check capability only after the digest comparison matched.

Discriminator witnesses were added to `task-work-ledger.local-working-copy-qualification02.vtk06-core.test.ts`
(C3-D1/D2/D3/D3n order/suppression on the exported production entry; C3-O1 observes ACTUAL `git status`
invocations through the fixture repository's `core.fsmonitor` hook with a positive control).

Executed against both sources (disposable git worktrees of the entry commit and of `2f20eb3`, no stash operations):

- HEAD `696b6c129`: **RED** — C3-D1 `expected ['scheme','producerIdentity',…(9)] to deeply equal []`;
  C3-D2 same (receipt + check reads before the assurance refusal); C3-D3 `expected ['checkId','definitionDigest'] to
  deeply equal []`; C3-D3n TypeError on an absent check after a task mismatch; C3-O1 PASS.
- Pre-C2 `2f20eb334`: **GREEN** — all five C3 witnesses pass (the two PART-1 kernel cases correctly fail there
  because the kernels do not exist at that commit).

Boundary classification: the throwing/recording proxies are BOUNDARY ROBUSTNESS observations on unauthenticated input;
no host capability is manufactured and no production reachability of a hostile receipt is claimed. The digest-mismatch
→ capability-probe suppression is structural (source control flow: the probe is the right operand of `||` after the
digest comparison); the WeakSet lookup itself has no observable side effect on a trusted check.

## 3. W1 — Adapter correction

Only `apps/vscode/src/sdk/task-work-ledger/local-working-copy-qualification.ts` changed. The two pure kernels
(`classifyLocalReceiptGate`, `classifyObservedLocalSubject`) and their contracts are byte-unchanged; the adapter now
supplies `TWLLocalReceiptGateFacts` and `TWLLocalObservedSubjectFacts` through lazy `get` accessors, so the kernel's
own access order (= the incumbent ordered-guard order) drives every read and probe:

- assurance ceiling → receipt capability (`hasLocalQualificationCapability`) → scheme → producer → task → session →
  workspace → check identity → definition-digest THEN authorized-check capability (`||` short-circuit) → outcome and
  `?? "outcome_not_pass"` fallback → `source` presence THEN `postSource` presence → one live observation →
  observed/supported index → readable paths → supported paths → subjectDigest equality → positive result.
- `input.receipt` itself is resolved lazily (the pre-C2 order refused before touching it).
- Observations: `current.head` is read only on a digest mismatch, and no field of a null observation is dereferenced.

After correction the C2+C3 suite is **16/16 GREEN**. Disposable eager-evaluation mutation control (facts converted
back to eager properties, no compiler error): the same four order witnesses fail again (RED) while the pure-domain
16384+64 conservation cases still pass; corrected source restored and re-verified 16/16.

Effect ordering across the suite is unchanged: all pre-existing C2 PART-2 cases pass with identical refusal
payloads; C3-O1 shows 0 `git status` invocations on early refusal and exactly 1 live observation on the admitted path.

## 4. W2 — Restoration / lifecycle closure

`task-work-ledger.applicability-authority-closure.dev03c1.w2-admission.test.ts` was corrected once:

- FIRST ACTIVATION and RESTORATION now use the SAME authentic registration seam
  (`attachTaskWorkLedgerForStartedSession`) with the same host-authorized executable obligation specification; the
  DEPENDENT item is added through the coordinator's own `proposeBreakdown`.
- The ACTUAL durable authorization record is asserted before disposal through the incumbent typed accessor
  (`readProductExecutableObligationAuthorization`): `itemId = behaviour`, `oracleDigest = AUTHORIZED_ORACLE_DIGEST`,
  `recordSessionId = identity`. It is never written by hand.
- Disposal uses the production `disposeTaskWorkLedgerBinding` seam (the earlier `binding.dispose()` left the attach
  registry entry in place, which made the second attach return the same non-restored binding — diagnosed, not
  bypassed).
- Restoration is observed (`coordinator.restored === true`); the restored load-time view yields the quantum
  (`activeItemId === null`) while the dependent allocation stays `in_progress`; the ledger is resumed through its own
  `resume()` and the dependent re-selected, asserting the ACTUAL owner (`activeItemId === dependent`) before the arm.
- STALE: the moved subject produces a real `currentEvidenceApplicabilityLapse()` for `behaviour`; ordinary work
  (`browser_action`, outside the bounded repair family) is DENIED by the stale-prerequisite decision naming the
  prerequisite (not the incumbent ownerless denial); `editor` remains inside the bounded repair window.
- RECOVERY: the same stale state admits `task_work_ledger` (control plane).
- NEGATIVE CONTROL added: a MISSING durable authorization record (record removed from the fixture's own session
  directory) refuses restoration (`null`), and a MISMATCHED oracle (committed oracle bytes moved after the record
  pinned them) refuses restoration (`null`). Incumbent DEV-02A suites independently cover the same boundary.
- The ordinary ownerless OBSERVED arm is preserved unchanged (TWL_QUALIFICATION_NONE, `editor`, incumbent denial).

Result: 4/4 PASS.

## 5. W3 — Requalification on the committed subject

The kernels, contracts, harness, mutants, case keys and annotated overlay are UNCHANGED, so C2's artifacts were
reused and the gate was rerun against the corrected committed source.

`tools/formal-verification/qualify.sh --kernel local-receipt-gate` (system Dafny 4.11.0, Node, Bun; the nix devShell
could not be fetched because the sandbox nix fetcher cache is read-only — the pinned Dafny major is identical):

```
1.source      PASS  spans conserved (classifyLocalReceiptGate:32e7d1379e7ce1ca classifyObservedLocalSubject:c3780f46f3f95f49)
2.contract    PASS  frozen contract bound (vtk06.contracts.frozen.txt)
3.regenerate  PASS  model deterministic sha256 0326bdb6cee03a90
4.generated   PASS  generated bodies are the mechanical image of the conserved spans
5.coverage    PASS  target + proof declarations present
6.audit       PASS  0 findings
7.verify      PASS  4 verified / 0 errors / 0 timeouts
8.differential PASS #RECEIPT_GATE 16384/16384 (16384 unique keys, sha d5e26867db80); #OBSERVED_SUBJECT 64/64 (64 unique keys, sha 592d0fe72ab4)
9.domain      PASS  7 intended out-of-domain fixtures rejected
10.authority  PASS  local-working-copy-qualification.ts (1 delegation, 2 consumers)
11.conservation PASS 9000/9000, mismatches 0
11b.normalization PASS 3/3 rejected
14.correspondence PASS 12/12 cases; controls 8 verified; DM01–DM03 3 rejected
QUALIFICATION_VERDICT=PASS  RESULT=PASS  EXIT=0
```

Evidence in this directory:
- `gate-local-receipt-gate.log` — sha256 `d5a893567aaf534ad0e4299a17f01cc6a39737e013d2a8838e13e3730979e5fe`
- `gate-receipt-local-receipt-gate.json` — sha256 `449122fa277c4b9cc78d910c0ae19c6e69070122867dde0378bfa57ce7986821`
- `extension-typecheck.log` — sha256 `dd6c4ff3b732c475b8cb827ca49107aa95f413172b29a479c620b29ab9506dde`, EXIT=0
  (`bun run protos && tsc --noEmit && check-types:compat && check-types:webview`)

Source binding and production delegation are reported separately: `1.source`/`2.contract`/`4.generated` bind the
union spans and declaration closure to the corrected production file, `10.authority` witnesses that
`consumeLocalWorkingCopyQualification` delegates to both verified kernels and that both consumers mention it, while
the exhaustive differential validates the kernel functions directly.

Mutation obligations executed: 11b (3/3 rejected), 14 correspondence controls (DM01–DM03 rejected). The vtk06 M01–M05
mutants were not individually re-executed in this run (kernels byte-unchanged); the M09 source-drift rejection is
evidenced by `1.source` re-binding the unchanged kernel spans against the changed production source.

## 6. Executable witnesses executed (focused Vitest on the corrected committed subject)

| Suite | Result |
| --- | --- |
| `task-work-ledger.local-working-copy-qualification02.vtk06-core.test.ts` (C2 PART 1/2 + C3) | 16/16 PASS |
| `task-work-ledger.applicability-authority-closure.dev03c1.w2-admission.test.ts` | 4/4 PASS |
| `task-work-ledger.local-working-copy-qualification01.lqs01.test.ts` | 16/16 PASS |
| `task-work-ledger.applicability-authority-closure.dev03c1.w0-red.test.ts` | 4/4 PASS |
| `task-work-ledger.applicability-authority-closure.dev03c1.w2-completion-pair.test.ts` | 3/3 PASS |
| `task-work-ledger.evidence-invalidation03.dev03.w5-matrix.test.ts` | 7/7 PASS |
| `task-work-ledger.dev02c03.individual-applicability.test.ts` | 3/3 PASS |
| `task-work-ledger.deterministic-execution-verification02a.dev02a-c2.restoration-liveness.test.ts` | 10/10 PASS |

`bun run verify:repository-hygiene`: PASS (18277 tracked paths, 0 ephemeral root fixtures).
`bun run check-types` (apps/vscode, includes `bun run protos`): EXIT=0.

## 7. Per-requirement evidence classes (honest)

- P01–P04 (kernel contract + exhaustive abstract domains + non-vacuity): FORMAL (Dafny) + EXECUTABLE (16384+64),
  re-executed on the corrected committed subject. Production delegation: `10.authority` source witness plus the
  adapter as the only production consumer of both kernels.
- P05–P07 / E06–E12: EXECUTABLE incumbent composition witnesses (tables above) and the C3 order/effect witnesses.
  These are composition witnesses over the real production seam — NOT formally verified graph or Elm semantics.
  - E08/P05 historical settlement retained on withdrawal AND unrelated applicable evidence conserved: DEV-03 w5-matrix
    AC-02/03/04/05/12/15 + individual-applicability dimensions.
  - E09/P06 repeated reconciliation idempotent; stale evidence cannot regain authority without fresh qualification:
    DEV-03 w5-matrix AC-06/AC-11/AC-13 + completion-pair FRESH.
  - E11 historical verified state vs current applicability vs outstanding projection observed separately: DEV-03
    w5-matrix AC-01…AC-15 + `currentEvidenceApplicabilityLapse()` assertion in W2 STALE.
  - E07/P07 selection and ordinary-work admission block stale dependencies, including an already-selected restored
    dependent; legitimate recovery remains available: W2 STALE/RECOVERY + w5-matrix AC-04/05.
  - E06/P03 premise (optional/legacy oracle behaviour preserved): unchanged by this ACT; the authorized-oracle digest
    remains part of the check definition and the W2 negative control re-executes the substitution refusal.
  - E04/E10 fresh requalification and subjectDigest vs HEAD semantics: vtk06 E02 (HEAD is detail only), lqs01 C08,
    w5-matrix AC-06/AC-13.
- The A1 production decision is conserved and qualified within the declared scope; the composition layer is
  executable evidence, not formal proof.

## 8. Limits and unresolved items

- No live-model, dogfood GUI, packaging, installation or push was performed (none authorized).
- The gate was run with system Dafny 4.11.0 rather than the nix devShell because the sandbox nix fetcher cache is
  read-only; the toolchain major matches the pinned flake (Dafny 4.11.0).
- The vtk06 M01–M05 semantic mutants were not individually re-executed (kernels byte-unchanged); executed mutation
  obligations are 11b, 14 and the kernel differential.
- The LQS01 `C01` positive initially failed on the uncommitted tree with `refusalReason: tracked_source_dirty` (the
  producer's own dirty-source refusal); it passes 16/16 on the committed subject.
- No unresolved failure remains on the committed subject.


