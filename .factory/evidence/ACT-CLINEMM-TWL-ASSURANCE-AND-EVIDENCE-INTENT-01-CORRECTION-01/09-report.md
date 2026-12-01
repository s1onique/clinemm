ACT-CLINEMM-TWL-ASSURANCE-AND-EVIDENCE-INTENT-01-CORRECTION-01 — HANDOFF

PRIMARY_ITEM : EPIC-CLINEMM-IECR/REC-06   (remains in_progress / acceptance pending)
REVIEWED_HEAD: cac86d818   (discovered ENTRY_HEAD; tracked tree clean at entry; branch reused)
SPEC        : ACT-CLINEMM-TWL-ASSURANCE-AND-EVIDENCE-INTENT-01
ARCHITECTURE: NOT reopened. The accepted assurance-admission architecture, the TWL
              kernel, scheduling, completion and evidence-location authority are
              unchanged. ONE production behaviour was added at the trusted settlement
              boundary (W2) and ONE grammar edge was closed (W3); the model-facing
              guidance was corrected (W4).

TERMINAL DISPOSITION: PASS_ASSURANCE_ADMISSION_QUALIFIED
                      (packaging is NOT claimed: by operator instruction it is
                       performed manually after this handoff — see W6)
RECORDED SEPARATELY : READ_ONLY_ENFORCEMENT_UNAVAILABLE
                      (unchanged by this correction; no write confinement is claimed)

================================================================================================
1. W1 — EXECUTION-SUBJECT AUTHORITY (corrected)
================================================================================================
  THE DEFECT. All twelve predecessor evidence records carried
  `source_head = 162a16b2b`, including receipts produced against the CORRECTED
  production source. The successor knowledge record then JUSTIFIED that binding
  ("Evidence records therefore carry source-head 162a16b2b (the tested base), not
  the publication commit"). A justification is not a measurement.

  THE MEASUREMENT (00-execution-subject-equivalence.txt). The per-file SHA-256
  inventory recorded by the predecessor was compared with the COMMITTED BLOBS of
  c92ec5479. All eight files match exactly:

    host-verification.ts                   1281e406…  == blob of c92ec5479
    coordinator.ts                         37180ef1…  == blob of c92ec5479
    contracts.ts                           6a24b550…  == blob of c92ec5479
    ledger-tool.ts                         f3254380…  == blob of c92ec5479
    vitest.config.ts                       1c178ae2…  == blob of c92ec5479
    vitest.config.aaei01-ablation.ts       c0b15058…  == blob of c92ec5479
    …intent01.test.ts                      a3729eb1…  == blob of c92ec5479
    …intent01.ablation.red-only.test.ts    7fdba57a…  == blob of c92ec5479

  The tree delta 162a16b2b..c92ec5479 restricted to production/test/config is
  EXACTLY those eight files, and the compiled Elm kernel digest
  2df46616867d5962f1acc6bfecd7a74f676c1ef350191997682d6ec5bb45e209 is unchanged in
  both states. Equivalence is therefore ESTABLISHED by hashes, and no expensive
  gate was rerun merely to correct metadata.

  THE CLASSIFICATION (all twelve, not one blanket re-bind):
    00 SOURCE-IDENTITY     publication/ledger state (records the entry head it names)
                                                                 → CORRECT, NOT withdrawn
    01 W1-RED              uncorrected production implementation  → CORRECT, kept
    02 CAUSAL-CHAIN        uncorrected production implementation  → CORRECT, kept
    03 GREEN               corrected production implementation    → withdrawn, re-bound
    04 ABLATION            corrected production implementation    → withdrawn, re-bound
    05 TYPECHECK           corrected production implementation    → withdrawn, re-bound
    06 LINT-FORMAT         corrected production implementation    → withdrawn, re-bound
    08 CONNECTED-WITNESSES corrected production implementation    → withdrawn, re-bound
    10 W4-READONLY-RECON   corrected production implementation    → withdrawn, re-bound
    09 REGRESSION-BASELINE MIXED COMPARISON (before 162a16b2b / after c92ec5479)
                                                                 → withdrawn, re-bound
    07 FWL-GATES           publication/ledger state               → withdrawn, re-bound
    11 REPORT              publication state (amended here)       → withdrawn, re-bound

  Nine native `evidence withdraw` operations (reason recorded) and nine distinct
  `-SUBJECT-BOUND` replacement identities with measured digest, byte size, the
  actual subject and, where applicable, the publication head. Original artifacts,
  byte sizes, digests and the historical records are conserved unchanged.
  The misleading knowledge record was corrected through the native `knowledge add`
  path under its existing identity (Git conserves the superseded text).


================================================================================================
2. W2 — LEGACY SETTLEMENT DISCRIMINATOR (RED reproduced, then corrected)
================================================================================================
  THE PREDECESSOR'S BLIND SPOT. It did not load a genuinely committed malformed
  obligation: it handed a condition STRING to `contractForItem`. Nothing was
  durable, nothing was restored, and the settlement boundary was never exercised.

  THE REAL SUBJECT. Two disposable ledgers were created by the ACTUAL PREDECESSOR
  PRODUCTION IMPLEMENTATION (a worktree at the reviewed head 162a16b2b, driving the
  real tool -> real coordinator -> real compiled Elm kernel -> real sidecar store):
    fixtures/aaei01-predecessor-legacy.work-ledger.json           (6fb0adc4…)
      prose root under `semantic_attestation_authorized`, then proposeBreakdown
      committed ONE EXACT dogfood-08 malformed condition
      (`structure:docs/round-c/repo-identity.md|HEAD 42de653b…`) as a
      `semantic_attestation` CHILD obligation.
    fixtures/aaei01-predecessor-legacy-attested.work-ledger.json  (6c08e186…)
      the same, with the predecessor settling it by model attestation — a
      HISTORICAL TERMINAL DISPOSITION that must be conserved untouched.

  THE FIVE QUESTIONS, answered from the durable fixtures through the CORRECTED
  restore path with legitimate evidence and the existing settlement prerequisites:

    1. The original condition and assurance remain BYTE-IDENTICAL.        CONSERVED
    2. Host verification CANNOT return verified: the contract is
       `malformed_machine_condition` and the verdict is `unavailable`.   CONFIRMED
    3. Can a new attest_completion settle the malformed obligation?
       BEFORE: YES — `ok:true, committed`; the child became `attested`, its
       attestation was recorded, and `mandatoryOutstanding` no longer listed it.
       AFTER:  REFUSED (`malformed_machine_condition_not_attestable:<itemId>`),
       no attestation, no revision advance.                       RED → CORRECTED
    4. Can premature parent completion be authorized through that settlement?
       BEFORE: YES — the root attestation COMMITTED and the root became `attested`.
       (`terminal` stayed null, so the ledger still reported not-terminal, but it
       carried a FALSE durable statement that the parent was done.)
       AFTER:  REFUSED (`unresolved_children:root`); the root stays `in_progress`,
       carries no attestation, and `terminal` stays null.        RED → CORRECTED
    5. The EXISTING authorized withdrawal + additive replacement lifecycle safely
       recovers it: withdrawal conserves the record (condition, conditionId,
       assurance and withdrawal reason unchanged), and the replacement proposed
       under a NEW identity with the accepted syntax is admitted as a
       `host_verification` obligation that the host then VERIFIES against the
       existing artifact.                                                 WORKS

  THE CORRECTION (no kernel change, no migration subsystem, no historical rewrite).
  A NEW SEMANTIC DISCHARGE of an already-committed malformed reserved condition is
  refused at the TWO seams that must agree:
    - the trusted coordinator seam (`attestSemanticCompletion`), which protects
      direct callers; and
    - the model-facing composed path (`attest_completion`), which refuses BEFORE
      opening a verification request so a refused completion intent leaves no
      half-applied `awaiting_verification` state.
  The committed record is adopted on restore exactly as committed: adopting the
  predecessor's assurance class is CONSERVATION, and `snapshotValid` is unchanged,
  so a snapshot whose malformed obligation was already attested by the predecessor
  still loads and is not reclassified, rewritten or deleted (control W2.6).


================================================================================================
3. W3 — PARSER EDGE CASE (whitespace-only path)
================================================================================================
  THE DEFECT, reproduced through the real classifier:
    parseMachineCheckableCondition("structure:   :HEAD")
      => { kind: "artifact_structure", path: "", requiredMarkers: ["HEAD"] }
  The lazy `(.+?)` in `/^structure:\s*(.+?)\s*:\s*(.+)$/is` is satisfied by a SINGLE
  SPACE (the parser backtracks `\s*` by one character) and `structure[1].trim()`
  yields the EMPTY path — a "name" that is not a name. It was classified
  `machine_checkable` and committed through the trusted admission path.

  PARSER CLASSIFICATION vs DOWNSTREAM ARTIFACT ADMISSION — a MEASURED distinction,
  not a conflation. `classifyArtifactAdmissibility("")` answers `admissible`
  (`admissible_future_artifact`) with the observation ROOT DIRECTORY as the path,
  because `path.resolve(root, "")` IS the root; while `resolveArtifactPath("")`
  answers `none`, so `verifyItemContract` answers `unverified` forever. Containment
  therefore cannot be the control point for this shape — the grammar is. Control
  W3.2b records that measurement.

  THE CORRECTION. Non-empty NORMALIZED paths are required for BOTH reserved forms
  (`exists:` could not previously reach the empty path; it is guarded identically).
  Existing NON-EMPTY MARKER semantics are unchanged. A refusal is a GRAMMAR
  failure, so the classifier reports `malformed_machine_condition` — never prose —
  and admission refuses with `malformed_machine_verification_condition:<itemId>`
  atomically (no sibling, no ownership change, no token advance, no durable write,
  no receipt).
  The documented valid grammar is NOT narrowed: spaces in a path, spaces inside a
  marker, `|` inside a path when a later colon separates the markers, relative and
  absolute paths, and the case-insensitive token with outer whitespace all remain
  accepted (control W3.1b).

  ABLATION. Removing ONLY the non-empty-path requirement flips exactly W3.1, W3.2
  and W3.3 back to failing (03-w3-parser-edge-red.txt); the two LAYER controls stay
  green in both states, as they must.

================================================================================================
4. W4 — EVIDENCE-INTENT WORDING
================================================================================================
  REMOVED (unsupported): "the task's read-only/write constraints remain binding and
  are ENFORCED BY THE TOOLS that perform those operations". No task-wide read-only
  mode exists at the editor, command or external-tool seams, and none consults the
  observation grant, so that sentence asserted an execution-surface guarantee the
  host does not provide.

  STATED NOW, explicitly: observation authority is NOT mutation authority; the
  task's constraints (including any read-only or write restriction) remain binding;
  observation roots do NOT enforce write confinement; NEW evidence belongs in a
  PERMITTED DESTINATION and only where the task's actual mutation permission allows
  writing; and EXISTING evidence may suffice — artifacts are not mandatory.
  READ_ONLY_ENFORCEMENT_UNAVAILABLE stays the separately recorded infrastructure
  limitation. No permission subsystem, sandbox, classifier or task-policy store was
  introduced.

  HISTORICAL ATTRIBUTION CORRECTED. The predecessor comment asserted as fact that
  dogfood 08 "read such a grant as permission to CREATE an artifact … which crossed
  a read-only task boundary". The write is observable in that session; the CAUSAL
  claim is not. The observation grant is recorded as a PLAUSIBLE CONTRIBUTION to
  that behaviour, with deterministic causation NOT established — no transcript,
  ablation or controlled replay isolates it, and the grant is not the only wording
  present in that session. The guidance was corrected because it was unsupported,
  not because causation was proved.


================================================================================================
5. W5 — QUALIFICATION
================================================================================================
  W2 legacy settlement discriminator      8/8      [02-w2-w3-green.txt]
  W3 parser edge + predecessor controls   23/23    [02-w2-w3-green.txt]
  All TWL suites (base config)            32 files / 326 tests   [04-twl-suites.txt]
  Connected verification witness (bridge) 4/4      [05-connected-witnesses.txt]
  Standard typecheck                      exit 0   [06-typecheck.txt]
  Bridge typecheck, FROZEN baseline       5 diagnostics match — NOT refreshed
                                                   [06-typecheck.txt]
  Biome check / format (6 touched files)  exit 0   [07-lint-format.txt]
  Native ledger validation + board drift  PASSED / OK   [08-fwl-gates.txt]
  Release-only ablations                  settlement: exactly W2.3/W2.3b/W2.4 fail
                                          parser:     exactly W3.1/W3.2/W3.3 fail
                                          [01-…-red.txt, 03-…-red.txt]

  PRE-EXISTING DRIFT, NOT REPAIRED, NOT REOPENED. The RBE01 test-domain
  config-contract failure is unchanged. Stale gate-summary schemas and receipt
  whitespace were left untouched by instruction.
  CORRECTED CLAIM: the bridge failing-FILE sets were NOT identical — 14 files at the
  uncorrected production source versus 15 with the correction
  (pending-prompt-lifecycle-discriminator01.ocrrd01.c24-c-bridge.test.ts is the
  fifteenth). That test appeared AND disappeared across two runs of the SAME
  corrected tree, so it is INTERMITTENT; intermittency alone does NOT establish
  causal independence from this change. Non-attribution rests instead on: the
  correction touches only apps/vscode/src/sdk/task-work-ledger/*, no failing file
  references task-work-ledger at all (per-file reference count = 0), and bounded
  isolation was therefore not needed to rule out a new regression.
  CORRECTED DOCUMENTATION: the ablation witness's header now invokes its DEDICATED
  config (vitest.config.aaei01-ablation.ts), not the excluding base config. The
  previously documented `--config vitest.config.ts <file>` cannot execute the
  witness at all, because Vitest applies `exclude` even with a positional filter.

================================================================================================
6. W6 — PACKAGING AND DOGFOOD 09 HANDOFF (DELEGATED TO THE OPERATOR)
================================================================================================
  The bounded correction was COMMITTED, and packaging is performed MANUALLY by the
  operator. Nothing was left half-built, and no substitute artifact was produced or
  claimed.

  CORRECTION COMMIT (the packaging source): 4b2da5c48de9dc363f49b797a34cbbf98c814d2f
  source tree identity                  : ab588ec58027e0d4f40da38eb985e8b3e9043250
  tracked tree at commit                : clean

  WHAT THE OPERATOR MUST BIND when packaging (the identity facts are already fixed
  by this correction, so no re-derivation is needed):
    - source HEAD  4b2da5c48de9dc363f49b797a34cbbf98c814d2f, tree ab588ec58…
    - the packaged implementation must CONTAIN the corrected admission (the
      non-empty-normalized-path requirement in `parseMachineCheckableCondition`) and
      the corrected settlement boundary (no
      `malformed_machine_condition_not_attestable`-eligible attestation path);
    - it must contain the CORRECTED evidence-intent wording: the bundle must NOT
      contain the removed sentence "read-only/write constraints remain binding and
      are enforced by the tools that perform those operations", and must contain
      "Observation authority is not mutation authority";
    - the compiled Elm kernel identity MUST be unchanged:
      2df46616867d5962f1acc6bfecd7a74f676c1ef350191997682d6ec5bb45e209
      (matching `vendor/task-work-ledger.js.sha256`). No Elm source was touched.
    - do NOT install a build whose identity differs from the above; if a different
      build is produced, its identity must be established before use.

  CANONICAL PIPELINE (unchanged, for reference):
      python3 scripts/build-dogfood-vsix.py --force
    It requires a CLEAN tracked tree and stamps the artifact with the HEAD it builds.
    In THIS authoring sandbox that pipeline cannot complete its first step: the
    fresh-worktree `bun install --frozen-lockfile` fails with
    "EPERM accessing temporary directory" because the sandbox denies writes to
    `$HOME/.bun/install/cache` (8.4 GB, not writable here) and to any new directory
    under `$HOME`. That is an ENVIRONMENT limitation of the authoring sandbox, NOT a
    property of the commit; it was reproduced with three temp-dir configurations and
    is why packaging was left to the operator.

  DOGFOOD 09 SETUP (for the operator, unchanged requirements):
    - The same task and model configuration as the previous dogfood sessions, with
      NO operator decomposition guidance (the model must discover the admission
      syntax from the tool's own refusal guidance).
    - A DISPOSABLE, CLEAN Keycloak checkout at the expected source revision.
    - Do NOT claim enforced read-only execution: task-wide read-only enforcement is
      unavailable (READ_ONLY_ENFORCEMENT_UNAVAILABLE), so filesystem conservation of
      the audited checkout must be MEASURED INDEPENDENTLY (byte-level tree digest
      before/after) and reported as a measurement, never as enforcement.
    - REC-06 stays in_progress / acceptance pending until LIVE qualification.

================================================================================================
7. REMAINING LIVE OBLIGATIONS
================================================================================================
  - REC-06 stays in_progress / acceptance pending until LIVE qualification.
  - The two malformed obligations committed by dogfood 08 are CONSERVED: immutable
    conditions, assurance classes and dispositions untouched. They can no longer be
    discharged by attestation; their only safe disposition is the existing
    withdraw + additive replacement lifecycle, which requires explicit authority for
    those live obligations. No historical dogfood session was modified or resumed.
  - READ_ONLY_ENFORCEMENT_UNAVAILABLE remains an infrastructure fact.
  - Pre-existing RBE01 contract drift remains.
