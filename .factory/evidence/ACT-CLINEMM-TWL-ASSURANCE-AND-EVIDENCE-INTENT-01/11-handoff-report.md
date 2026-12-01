ACT-CLINEMM-TWL-ASSURANCE-AND-EVIDENCE-INTENT-01 — HANDOFF (W7)

PRIMARY_ITEM : EPIC-CLINEMM-IECR/REC-06  (remains in_progress / acceptance pending)
REVIEWED_HEAD: 162a16b2b  (= discovered ENTRY_HEAD; tracked tree clean at entry)

TERMINAL DISPOSITION: PASS_ASSURANCE_ADMISSION_REPAIRED
RECORDED SEPARATELY : READ_ONLY_ENFORCEMENT_UNAVAILABLE
                      (does not invalidate the assurance-admission repair; it prevents
                       claiming enforced read-only task conservation)

================================================================================================
1. QUALIFIED SOURCE HEAD AND TREE IDENTITY
================================================================================================
  See 00-source-identity.txt. Correction applied on ENTRY_HEAD 162a16b2b, branch `main`
  (reused, not created). Changed production source (4 files, all under
  apps/vscode/src/sdk/task-work-ledger/): host-verification.ts, coordinator.ts,
  contracts.ts, ledger-tool.ts. Plus apps/vscode/vitest.config.ts (one exclusion) and
  three added artifacts (two test files + one ablation config). NO ELM CHANGE: the kernel
  digest 2df46616867d5962f1acc6bfecd7a74f676c1ef350191997682d6ec5bb45e209 still matches its
  committed .sha256, and `git status --porcelain -- apps/vscode/elm` is empty.

================================================================================================
2. EXACT CAUSAL DISCRIMINATOR
================================================================================================
  `contractForItem` ended with `return parsed ?? { kind: "semantic_claim", claim: condition }`.
  A MALFORMED RESERVED condition (`structure:...|...`, pipe instead of the path/marker colon)
  parsed to `null`, so it was re-typed as SEMANTIC PROSE. `deriveEffectiveAssurance` then saw
  `kind === "semantic_claim"`, and under an authorizing policy produced
  `semantic_attestation`. `findInadmissibleConditions` had `if (contract === null) continue`,
  so MACHINE-ARTIFACT ADMISSION WAS BYPASSED for precisely that classification, and the
  malformed condition committed.

  Executable evidence: 01-w1-red-against-uncorrected-source.txt (11 failed / 7 passed against
  the uncorrected source) and 04-ablation-corrected-source.txt (the same assertions pass on the
  uncorrected source, fail on the corrected one). Mechanism transcript: 02-causal-chain-mechanism.txt.

================================================================================================
3. CORRECTED CONDITION CLASSIFICATION CONTRACT
================================================================================================
  ONE authority, `classifyVerificationCondition` in host-verification.ts, built from the
  EXISTING grammar (no second parser, no heuristic):

    A. `machine_checkable`           — reserved syntax that satisfies `exists:` / `structure:`
                                       grammar → host-verification obligation.
    B. `malformed_machine_condition` — OPENS with a reserved prefix (case-insensitive,
                                       whitespace-tolerant before the separator) but fails the
                                       grammar → REFUSED at admission; never semantic.
    C. `semantic_claim`              — genuine prose with no reserved prefix, or
       `absent`                        no condition at all → existing policy semantics.

  Reservation is ANCHORED at the start, so prose that merely CONTAINS a reserved word
  ("Record which files exist: …") stays semantic (control C).

  The SAME rule is applied by one admission scan (`findInadmissibleConditions`) to:
  root initialization, host-supplied initial children, `propose_breakdown`, `decompose_item`,
  and direct coordinator callers (controls I, L).

  Malformed is reported BEFORE inadmissible, with reason
  `malformed_machine_verification_condition:<itemId>` (W3). All-or-nothing is preserved:
  no partial sibling commitment, no ownership change, no mutation-token advancement, no
  durable write, no fabricated receipt, and no durable ambiguity (controls H, J, P and the
  reconciliation control).

  Malformed input is NEVER repaired by guessing: no artifact, marker or separator is invented.

================================================================================================
4. SEMANTIC AND MACHINE ASSURANCE REMAIN DISTINCT
================================================================================================
  - `verifyItemContract` answers `unavailable` for `malformed_machine_condition` — never
    `verified`, and deliberately not `unverified` (which would falsely imply a missing artifact).
  - `deriveEffectiveAssurance` returns `host_verification` for reserved-but-malformed syntax
    under EVERY policy, so such a shape can never become newly attestation-eligible.
  - Controls E and O: a VALID `exists:`/`structure:` condition stays `host_verification` even
    when semantic assurance was explicitly requested, and is verified by the host.
  - Control C: genuine prose and an absent condition keep their existing
    `semantic_attestation` eligibility under an authorizing policy.

================================================================================================
5. EXISTING READ-ONLY ENFORCEMENT CAPABILITIES AND LIMITATIONS
================================================================================================
  READ_ONLY_ENFORCEMENT_UNAVAILABLE — see 10-w4-read-only-enforcement-reconnaissance.txt.
  No task-wide read-only execution mode exists at the editor, command or external-tool seams;
  none of them consults the TWL observation grant, so the grant cannot confine writes.
  Workspace and evidence-directory permissions cannot be expressed independently AS
  PERMISSIONS (only as observation scopes). This ACT therefore presents the corrected wording
  as BOUNDED GUIDANCE, not as enforced write confinement.
  Control N is a COOPERATIVE SCRIPTED model: the audited tree is byte-identical, which proves
  the script stayed inside the boundary and does NOT prove confinement.

================================================================================================
6. EVIDENCE-PRODUCTION PERMISSION FINDINGS
================================================================================================
  - `evidenceLocations` = OBSERVATION roots only (allowedRoots + the live, re-resolved
    `observationRoots()` grant). An absent/empty grant authorizes NOTHING.
  - Artifacts CAN be produced in the session-owned evidence directory, but only through the
    ordinary write-capable tools — the same tools that write anywhere else the task may write.
  - The model-facing wording now states: observation != write permission; existing evidence may
    be cited inside the authorized roots; NEW evidence should preferentially use the existing
    session-owned evidence directory subject to the task's ACTUAL mutation permission;
    read-only constraints remain binding; evidence artifacts are NOT mandatory when legitimate
    existing observations suffice (TWL_EVIDENCE_LOCATION_NOTICE -> `evidenceLocationsNote`).
  - No filesystem permission widened; no permission manager, sandbox, NL classifier or
    persistent task-policy subsystem added; the existing evidence-location lifecycle reused.

================================================================================================
7. EXECUTED GATES
================================================================================================
  W1 RED (uncorrected source)      : 11 failed / 7 passed          [01-...]
  W1/W5 GREEN (corrected source)   : 18/18 primary; 313/313 TWL    [03-...]
  Ablation (uncorrected)           : ablation witness PASSES       [01-... part b]
  Ablation (corrected)             : ablation witness FAILS        [04-...]
  Connected witnesses              : 4/4 bridge connected witness; 50/50 evidence-location
                                     + lifecycle + connected suites [08-...]
  Standard typecheck               : exit 0, no diagnostics        [05-...]
  Bridge typecheck (frozen baseline, NOT refreshed) : 5 diagnostics match baseline [05-...]
  Lint / format (touched files)    : biome check exit 0 (1 info, pre-existing convention);
                                     biome format exit 0           [06-...]
  Native FWL ledger validation     : ledger validation PASSED      [07-...]
  Generated board drift check      : OK (matches canonical ledger) [07-...]
  Regression baseline              : RBE01 config-contract fails IDENTICALLY before and after
                                     (pre-existing drift, not repaired); bridge failing-FILE
                                     sets were NOT identical (14 at the uncorrected head vs 15
                                     with the correction), and NO failing file references
                                     task-work-ledger  [09-...]

  W5 CONTROL MATRIX — all executed in 03-... (primary file, 18 tests):
    A exact dogfood conditions refused ................ W1.RED x3
    B missing path / missing markers refused .......... W2-B (12 malformed forms)
    C reserved-prefix case/whitespace consistent ...... W2-B + W2-C
    D genuine prose / absent retain policy semantics .. W2-C
    E valid exists/structure stay host-verified ....... W2-A
    F valid future artifacts stay admissible .......... W5-F
    G foreign observation root still refused .......... W5-G
    H mixed valid/malformed refuses atomically ........ W5-H
    I initialization + direct coordinator cannot bypass  W5-I, W5-L
    J refusal preserves ownership/token/snapshot ...... W5-H, W5-P
    K evidence-location identity/incarnation/deletion
      unchanged ....................................... 24/24 evidence-location suite (08-...)
    L no alternative mutation operation admits it ..... W5-L (+ reconciliation control)
    M disabled TWL behavior unchanged ................. W5-M
    N read-only task w/ legitimate evidence production
      (COOPERATIVE, not enforcement) ................. W5-N
    O write-capable tasks unaffected .................. W5-O
    P no extra inference call / scheduling transition . W5-P

  CORRECTION-01 (W5) — TWO CORRECTIONS TO THIS SECTION:
    1. The regression-baseline row above said the bridge failing-FILE set was
       "unchanged". That is FALSE and is corrected here: it was 14 files at the
       uncorrected production source and 15 with the correction. The ONE extra file
       (pending-prompt-lifecycle-discriminator01.ocrrd01.c24-c-bridge.test.ts) is a
       timing-sensitive pending-prompt test that appeared AND disappeared across two
       runs of the SAME corrected tree, so it is INTERMITTENT. Intermittency alone
       does not establish causal independence from this change; the basis for the
       non-attribution is that the correction touches only
       apps/vscode/src/sdk/task-work-ledger/*, that no failing file references
       task-work-ledger at all, and that the file is not reached by anything this
       change modifies (see 09-regression-baseline.txt for the per-file reference
       count).
    2. The ablation witness's invocation documentation pointed at the BASE config
       (`--config vitest.config.ts <file>`). That invocation cannot run the witness:
       Vitest applies `exclude` even with a positional filter, so the base config
       finds no test files. The documented command is corrected to the witness's
       dedicated config `vitest.config.aaei01-ablation.ts`, which includes exactly
       that file and excludes nothing.

================================================================================================
8. REMAINING LIVE OBLIGATIONS
================================================================================================
  - REC-06 stays in_progress / acceptance pending.
  - Dogfood 08 disposition HALT_READ_ONLY_CONTRACT_VIOLATED is HISTORICAL and untouched. The
    two malformed obligations already committed there are CONSERVED, not rewritten: their
    immutable conditions, assurance classes and dispositions are preserved, and the classifier
    now reports them as `malformed_machine_condition` (host verification answers `unavailable`).
    Their safe future disposition is the EXISTING withdraw/replace lifecycle; any correction to
    those live obligations requires explicit authority and evidence conservation. No historical
    dogfood session was modified, deleted or resumed.
  - READ_ONLY_ENFORCEMENT_UNAVAILABLE remains open as an infrastructure fact, not as a defect
    of this repair.
  - Pre-existing RBE01 config-contract drift remains (out of scope here).
  - No VSIX was packaged in this ACT, by instruction.
